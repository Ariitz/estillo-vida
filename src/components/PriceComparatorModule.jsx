import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Search,
  Plus,
  Star,
  Award,
  RotateCcw,
  ThumbsUp,
  ThumbsDown,
  HelpCircle,
  Save,
  Trash2,
  ArrowUpDown,
  PlusCircle,
  X,
  Camera,
  Sparkles,
  Loader2,
  RefreshCw,
  Image as ImageIcon,
  ChevronDown,
  ShoppingCart,
  ShoppingBag,
  Pencil,
  Store,
  AlertTriangle,
  Layers,
  Tag,
  Heart,
  MessageSquare,
  Check,
  Compass,
  Calendar,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  ClipboardList,
  Scale,
  Receipt,
  Ban,
  Copy,
  ShieldAlert
} from 'lucide-react';
import { compressImage, analyzeProductImage, analyzeReceiptImage, analyzePriceTagImage, isCrypticReceiptProductName, suggestStoresAndEquivalents, suggestPossibleProducts, generateFallbackStoreSuggestions } from '../utils/geminiService';
import { findSimilarity, findSimilarHouseholdItems, findHouseholdSimilarity, normalizeString, matchesFlexibleSearch, scoreHouseholdItemSearch } from '../utils/similarity';
import { safeNumber, sanitizeHouseholdItem, sanitizeHouseholdList } from '../utils/sanitizers';
import { getLocalDateString, formatDisplayDate } from '../utils/dateUtils';

/**
 * Compares a price seen in a store strictly against the user's own registered products
 * and subproducts in householdItems (including their last registered dates).
 */
export const evaluateInStorePriceAgainstRegistered = ({
  productQuery = '',
  varietyQuery = '',
  storeName = '',
  price = '',
  quantity = '',
  householdItems = [],
  explicitTargetItem = null
}) => {
  const safeList = sanitizeHouseholdList(householdItems);
  const cleanStore = String(storeName || '').trim();
  const cleanProd = String(productQuery || explicitTargetItem?.name || '').trim();
  const cleanVar = String(varietyQuery || '').trim();
  const normVar = normalizeString(cleanVar);

  // 1. Collect matching user-registered items
  const matchedMap = new Map();
  if (explicitTargetItem && explicitTargetItem.id) {
    const freshTarget = safeList.find(i => i.id === explicitTargetItem.id) || explicitTargetItem;
    matchedMap.set(freshTarget.id, { item: freshTarget, matchReason: 'exact_item' });
  }

  if (cleanProd.length >= 2) {
    const simByProd = findSimilarHouseholdItems(cleanProd, safeList, 4);
    simByProd.forEach(m => {
      if (m.item && !matchedMap.has(m.item.id)) {
        matchedMap.set(m.item.id, { item: m.item, matchReason: m.matchType });
      }
    });
  }

  if (cleanVar.length >= 3) {
    const simByVar = findSimilarHouseholdItems(`${cleanProd} ${cleanVar}`.trim(), safeList, 4);
    simByVar.forEach(m => {
      if (m.item && !matchedMap.has(m.item.id)) {
        matchedMap.set(m.item.id, { item: m.item, matchReason: 'subproduct_match' });
      }
    });
  }

  const matchedItems = Array.from(matchedMap.values()).map(v => v.item);

  // 2. Flatten all registered store entries from matched items
  const registeredEntries = [];
  matchedItems.forEach(mItem => {
    const stores = Array.isArray(mItem.stores) ? mItem.stores : [];
    stores.forEach(st => {
      const p = safeNumber(st.price, 0);
      const q = safeNumber(st.quantity, 1);
      if (p <= 0 || q <= 0) return;
      const u = typeof st.unitPrice === 'number' && !isNaN(st.unitPrice) && st.unitPrice > 0
        ? st.unitPrice
        : p / q;
      const stVar = String(st.variety || '').trim();
      const normStVar = normalizeString(stVar);
      const isSameStore = cleanStore && st.storeName?.toLowerCase().trim() === cleanStore.toLowerCase();
      const isSameOrSimilarVariety = Boolean(
        normVar && normStVar && (
          normStVar === normVar ||
          normStVar.includes(normVar) ||
          normVar.includes(normStVar)
        )
      );
      const isFavVar = Boolean(
        mItem.favoriteVariety &&
        stVar &&
        mItem.favoriteVariety.toLowerCase().trim() === stVar.toLowerCase()
      );
      const opObj = stVar ? mItem.varietyOpinions?.[stVar] : null;

      registeredEntries.push({
        itemId: mItem.id,
        itemName: mItem.name,
        itemCategory: mItem.category,
        storeName: st.storeName || 'Tienda',
        variety: stVar,
        price: p,
        quantity: q,
        unitPrice: u,
        updatedAt: st.updatedAt || 'Fecha previa',
        isSameStore,
        isSameOrSimilarVariety,
        isFavoriteVariety: isFavVar,
        opinion: opObj?.opinion || '',
        rating: opObj?.rating || ''
      });
    });
  });

  // Sort registered entries by unitPrice ascending
  registeredEntries.sort((a, b) => a.unitPrice - b.unitPrice);

  const otherStoreEntries = registeredEntries.filter(e => !e.isSameStore);
  const sameStoreEntries = registeredEntries.filter(e => e.isSameStore);
  const sameVarietyEntries = registeredEntries.filter(e => e.isSameOrSimilarVariety);

  const candidatePriceNum = safeNumber(price, 0);
  const candidateQtyNum = safeNumber(quantity, 1);
  const hasCandidatePrice = candidatePriceNum > 0 && candidateQtyNum > 0;
  const candidateUnitPrice = hasCandidatePrice ? candidatePriceNum / candidateQtyNum : 0;

  const cheapestOverall = registeredEntries.length > 0 ? registeredEntries[0] : null;
  const cheapestOtherStore = otherStoreEntries.length > 0 ? otherStoreEntries[0] : null;
  const cheapestSameVariety = sameVarietyEntries.length > 0 ? sameVarietyEntries[0] : null;

  let decisionVerdict = null;
  if (hasCandidatePrice) {
    if (registeredEntries.length === 0) {
      decisionVerdict = {
        code: 'first_record',
        badge: '🆕 Primer Registro',
        title: 'No tenías precios previos registrados para este producto',
        message: `Este será tu primer precio de referencia en ${cleanStore || 'esta tienda'} ($${candidateUnitPrice.toFixed(3)} / ud).`,
        color: 'blue'
      };
    } else {
      const refEntry = cheapestOtherStore || cheapestOverall;
      const diffUnit = candidateUnitPrice - refEntry.unitPrice;
      const pctDiff = refEntry.unitPrice > 0 ? ((diffUnit / refEntry.unitPrice) * 100) : 0;

      if (candidateUnitPrice <= refEntry.unitPrice * 1.005) {
        const savingsPct = Math.abs(pctDiff).toFixed(1);
        decisionVerdict = {
          code: 'buy_best',
          badge: '🟢 ¡Conviene Comprar Aquí!',
          title: candidateUnitPrice < refEntry.unitPrice
            ? `¡Es el mejor precio! Ahorras ${savingsPct}% vs tu mejor registro (${refEntry.storeName})`
            : `Iguala tu mejor precio registrado (${refEntry.storeName})`,
          message: `Aquí te sale en $${candidateUnitPrice.toFixed(3)}/ud ($${candidatePriceNum.toFixed(2)} por ${candidateQtyNum} u), mientras que en ${refEntry.storeName}${refEntry.variety ? ` (${refEntry.variety})` : ''} lo registraste el ${formatDisplayDate(refEntry.updatedAt)} a $${refEntry.price.toFixed(2)} ($${refEntry.unitPrice.toFixed(3)}/ud).`,
          color: 'emerald'
        };
      } else if (pctDiff <= 12) {
        decisionVerdict = {
          code: 'buy_competitive',
          badge: '🟡 Precio Cercano / Competitivo',
          title: `Cuesta +${pctDiff.toFixed(1)}% más por unidad que en ${refEntry.storeName}`,
          message: `En ${refEntry.storeName}${refEntry.variety ? ` (${refEntry.variety})` : ''} lo registraste el ${formatDisplayDate(refEntry.updatedAt)} a $${refEntry.price.toFixed(2)} (${refEntry.quantity} u = $${refEntry.unitPrice.toFixed(3)}/ud). La diferencia es pequeña ($${diffUnit.toFixed(3)}/ud), por lo que puedes comprarlo si ya estás aquí o si prefieres esta variedad.`,
          color: 'amber'
        };
      } else {
        decisionVerdict = {
          code: 'skip_expensive',
          badge: '🔴 Más Caro que en tus Registros',
          title: `En ${refEntry.storeName} lo tienes registrado ${pctDiff.toFixed(1)}% más barato`,
          message: `En ${refEntry.storeName}${refEntry.variety ? ` (${refEntry.variety})` : ''} registraste en la última fecha (${formatDisplayDate(refEntry.updatedAt)}) un precio de $${refEntry.price.toFixed(2)} (${refEntry.quantity} u = $${refEntry.unitPrice.toFixed(3)}/ud). Aquí en ${cleanStore || 'esta tienda'} te cuesta $${candidateUnitPrice.toFixed(3)}/ud. Conviene comprarlo allá salvo que te urja hoy.`,
          color: 'rose'
        };
      }
    }
  }

  return {
    matchedItems,
    primaryItem: matchedItems[0] || explicitTargetItem || null,
    registeredEntries,
    otherStoreEntries,
    sameStoreEntries,
    sameVarietyEntries,
    cheapestOverall,
    cheapestOtherStore,
    cheapestSameVariety,
    hasCandidatePrice,
    candidatePriceNum,
    candidateQtyNum,
    candidateUnitPrice,
    decisionVerdict
  };
};

/**
 * Automatically derives a suggested subproduct / variety name when comparing
 * an incoming specific product name with an existing broader main product.
 * Example: newName: "Jamón de Pavo San Rafael", mainName: "Jamón" -> "Pavo San Rafael"
 */
export const deriveVarietySuggestion = (newName = '', mainName = '') => {
  if (!newName || !mainName) return '';
  const cleanNew = String(newName).trim();
  const cleanMain = String(mainName).trim();
  if (!cleanNew || !cleanMain) return '';
  if (cleanNew.toLowerCase() === cleanMain.toLowerCase()) return '';

  const escapedMain = cleanMain.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`\\b${escapedMain}\\b`, 'i');
  let remaining = cleanNew.replace(regex, '').trim();

  // Strip connector punctuation or common prepositions
  remaining = remaining.replace(/^[\s\-_/:\,]+/, '');
  remaining = remaining.replace(/^(de\s+|del\s+|con\s+|en\s+|para\s+)/i, '');
  remaining = remaining.replace(/^[\s\-_/:\,]+/, '').trim();

  return remaining || cleanNew;
};

export default function PriceComparatorModule({
  householdItems = [],
  setHouseholdItems,
  schedule = [],
  petData = {},
  showToast,
  geminiApiKey = ''
}) {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  
  // Selected subproduct / variety filter per product card: { [itemId]: 'ALL' | varietyName }
  const [selectedVarieties, setSelectedVarieties] = useState({});

  // Add item form state
  const [isAddingItem, setIsAddingItem] = useState(false);
  const [itemName, setItemName] = useState('');
  const [itemCategory, setItemCategory] = useState('Higiene');
  const [itemNotes, setItemNotes] = useState('');
  const [itemVerdict, setItemVerdict] = useState('yes');
  const [productImage, setProductImage] = useState('');
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false);
  const fileInputRef = useRef(null);
  
  // Store options in form with variety support
  const [storePrices, setStorePrices] = useState([
    { storeName: "Costco", variety: '', price: '', quantity: '' },
    { storeName: "Sam's Club", variety: '', price: '', quantity: '' }
  ]);
  
  // Quick Add store modal state
  const [addingStoreToItem, setAddingStoreToItem] = useState(null);
  const [newStoreName, setNewStoreName] = useState('Costco');
  const [newStoreVariety, setNewStoreVariety] = useState('');
  const [newStorePrice, setNewStorePrice] = useState('');
  const [newStoreQty, setNewStoreQty] = useState('');
  const [newStoreRating, setNewStoreRating] = useState('liked');
  const [newStoreOpinion, setNewStoreOpinion] = useState('');
  const [newStoreIsFavorite, setNewStoreIsFavorite] = useState(false);

  // Full item editing state
  const [editingItem, setEditingItem] = useState(null);

  // Similar product prompt modal state
  const [similarProductPrompt, setSimilarProductPrompt] = useState(null);

  // 1. Store & Equivalent Suggestions Explorer State ("Buscar sugerencias o tiendas donde puedan vender un producto o equivalente para ir a verificar")
  const [isExploringStores, setIsExploringStores] = useState(false);
  const [explorerQuery, setExplorerQuery] = useState('');
  const [explorerCategory, setExplorerCategory] = useState('All');
  const [explorerTargetItem, setExplorerTargetItem] = useState(null);
  const [storeSuggestionsResult, setStoreSuggestionsResult] = useState(null);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isExplorerProductPickerOpen, setIsExplorerProductPickerOpen] = useState(false);
  const explorerDropdownRef = useRef(null);

  // 2. Store Visit Mode State ("Elegir una tienda y tener la lista de productos que debo buscar para agregar en el comparador")
  const [isStoreVisitOpen, setIsStoreVisitOpen] = useState(false);
  const [selectedVisitStore, setSelectedVisitStore] = useState('Costco');
  const [storeVisitFilter, setStoreVisitFilter] = useState('to_verify'); // 'to_verify' | 'to_buy' | 'missing_here' | 'all'
  const [storeVisitSearch, setStoreVisitSearch] = useState('');
  const [storeVisitCategory, setStoreVisitCategory] = useState('All');
  const [quickPendingProductName, setQuickPendingProductName] = useState('');
  const [quickPendingVarietyName, setQuickPendingVarietyName] = useState('');

  // 3. In-Store Live Price Evaluator & Decision Maker State ("Si estoy en la tienda y veo el precio pueda agregarla y decirme si en otras tiendas tienen ese producto u otro similar comparado solo con los que yo ya registré")
  const [inStoreChecker, setInStoreChecker] = useState(null);
  // inStoreChecker shape: { targetItem: Object|null, productName: string, category: string, storeName: string, variety: string, price: string, quantity: string, rating: string, opinion: string, isFavorite: boolean }

  // 4. Receipt / Ticket & Shelf Price-Tag Photo Scanner State
  const [isReceiptScannerOpen, setIsReceiptScannerOpen] = useState(false);
  const [receiptScanMode, setReceiptScanMode] = useState('receipt'); // 'receipt' | 'price_tag'
  const [isScanningReceipt, setIsScanningReceipt] = useState(false);
  const [receiptImage, setReceiptImage] = useState('');
  const [receiptStoreName, setReceiptStoreName] = useState('');
  const [receiptStoreNeedsPrompt, setReceiptStoreNeedsPrompt] = useState(false);
  const [receiptStoreHint, setReceiptStoreHint] = useState('');
  const [receiptDate, setReceiptDate] = useState(() => getLocalDateString());
  const [receiptSummaryNote, setReceiptSummaryNote] = useState('');
  const [receiptRows, setReceiptRows] = useState([]);
  const [receiptMarkBought, setReceiptMarkBought] = useState(true);
  const receiptFileInputRef = useRef(null);
  const priceTagFileInputRef = useRef(null);
  const receiptStoreInputRef = useRef(null);

  // 5. Supermarket Shopping List State ("Lista de Súper incluyendo productos a NO comprar para no comprarlos por error")
  const [isShoppingListOpen, setIsShoppingListOpen] = useState(false);
  const [shoppingStoreFilter, setShoppingStoreFilter] = useState('All');
  const [includeRunningLowInList, setIncludeRunningLowInList] = useState(true);
  const [includeWishlistInList, setIncludeWishlistInList] = useState(false);
  const [includeDoNotBuyInCopy, setIncludeDoNotBuyInCopy] = useState(true);
  const [shoppingCheckedIds, setShoppingCheckedIds] = useState({});
  const [quickBuyName, setQuickBuyName] = useState('');
  const [quickBuyCategory, setQuickBuyCategory] = useState('Alimentos');
  const [quickBuyStore, setQuickBuyStore] = useState('');
  const [quickDoNotBuyName, setQuickDoNotBuyName] = useState('');
  const [quickDoNotBuyReason, setQuickDoNotBuyReason] = useState('');
  const [doNotBuySearch, setDoNotBuySearch] = useState('');
  const [showInlineDoNotBuyBanner, setShowInlineDoNotBuyBanner] = useState(true);
  const [showStoreVisitDoNotBuyBanner, setShowStoreVisitDoNotBuyBanner] = useState(true);

  // 6. Quick Short List: Registered products missing a price in a selected store ("Lista muy sencilla y corta")
  const [isMissingInStoreOpen, setIsMissingInStoreOpen] = useState(false);
  const [missingStoreSelected, setMissingStoreSelected] = useState('Costco');
  const [missingStoreCategory, setMissingStoreCategory] = useState('All');
  const [missingStoreSearch, setMissingStoreSearch] = useState('');
  const [missingHideDoNotBuy, setMissingHideDoNotBuy] = useState(true);
  const [missingCheckedIds, setMissingCheckedIds] = useState({});

  // Handle Photo Upload with Multimodal AI Vision
  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setIsAnalyzingImage(true);
      showToast('info', 'Procesando Foto', 'Comprimiendo y analizando etiqueta del producto...');
      
      const { dataUrl, base64, mimeType } = await compressImage(file, 800, 0.75);
      setProductImage(dataUrl);

      const parsed = await analyzeProductImage(base64, mimeType, geminiApiKey);
      if (parsed.name) setItemName(parsed.name);
      if (parsed.category) setItemCategory(parsed.category);
      if (parsed.notes) setItemNotes(parsed.notes);
      if (Array.isArray(parsed.stores) && parsed.stores.length > 0) {
        setStorePrices(parsed.stores.map(s => ({
          storeName: s.storeName || '',
          variety: s.variety || s.subproduct || s.brand || '',
          price: s.price || '',
          quantity: s.quantity || ''
        })));
      }

      showToast('success', '¡Producto Identificado!', `Se detectó "${parsed.name}" y se autollenaron los datos.`);
    } catch (err) {
      console.error('Vision analysis error:', err);
      showToast('warning', 'Lectura de Imagen', err.message || 'No se pudo leer la etiqueta automáticamente.');
    } finally {
      setIsAnalyzingImage(false);
      e.target.value = '';
    }
  };

  // Body scroll lock on modals open
  useEffect(() => {
    if (addingStoreToItem || editingItem || similarProductPrompt || inStoreChecker) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [addingStoreToItem, editingItem, similarProductPrompt, inStoreChecker]);

  // Close Store Explorer product dropdown when clicking outside
  useEffect(() => {
    if (!isExplorerProductPickerOpen) return;
    const handleClickOutside = (e) => {
      if (explorerDropdownRef.current && !explorerDropdownRef.current.contains(e.target)) {
        setIsExplorerProductPickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isExplorerProductPickerOpen]);

  const categories = ['All', 'Skincare', 'Dental', 'Higiene', 'Despensa', 'Limpieza', 'Mascota', 'Otros'];
  const storesPreset = [
    "Costco",
    "Sam's Club",
    "Bodega Aurrera",
    "Tiendas 3B",
    "Walmart",
    "Soriana",
    "Chedraui",
    "HEB",
    "Farmacias Guadalajara",
    "Farmacia Benavides",
    "Farmacia del Ahorro",
    "Petco",
    "Amazon",
    "Mercado Libre",
    "Liverpool"
  ];

  // Cross-check a receipt line item against user's registered householdItems
  const evaluateReceiptRow = (rowInput, storeName, itemsCatalog) => {
    const cleanStore = String(storeName || '').trim();
    const normStore = cleanStore.toLowerCase();
    const newPrice = safeNumber(rowInput.price, 0);
    const newQty = Math.max(1, safeNumber(rowInput.quantity, 1));
    const newVariety = String(rowInput.variety || '').trim();
    const normVar = normalizeString(newVariety);
    const userConfirmed = Boolean(rowInput.userConfirmed);

    // Detect cryptic POS codes / ambiguous abbreviations so they are NEVER auto-uploaded raw
    const crypticName = !userConfirmed && isCrypticReceiptProductName(rowInput.name, rowInput.rawTicketText);
    const needsClarification = !userConfirmed && (Boolean(rowInput.needsClarification) || crypticName);
    const defaultClarificationMsg = `El ticket muestra "${rowInput.rawTicketText || rowInput.name}" ($${newPrice.toFixed(2)}) y parece un código o abreviatura confusa. Dime qué producto es (o vincúlalo con uno existente) antes de subirlo.`;
    const clarificationQuestion = needsClarification
      ? String(rowInput.clarificationQuestion || defaultClarificationMsg).trim()
      : '';
    const possibleInterpretations = Array.isArray(rowInput.possibleInterpretations)
      ? rowInput.possibleInterpretations
      : [];

    let matchedItem = null;
    if (rowInput.matchedItemId && rowInput.matchedItemId !== '__NEW__') {
      matchedItem = itemsCatalog.find(it => it && it.id === rowInput.matchedItemId) || null;
    } else if (!needsClarification && rowInput.matchedItemId !== '__NEW__') {
      const simCandidates = findSimilarHouseholdItems(`${rowInput.name || ''} ${newVariety}`.trim(), itemsCatalog, 2);
      if (simCandidates.length > 0 && simCandidates[0].score >= 0.55) {
        matchedItem = simCandidates[0].item;
      }
    }

    if (needsClarification && !matchedItem) {
      return {
        ...rowInput,
        matchedItemId: '__NEW__',
        matchedItemName: '',
        suggestionType: 'needs_clarification',
        needsClarification: true,
        userConfirmed: false,
        clarificationQuestion,
        possibleInterpretations,
        previousPrice: null,
        previousQty: null,
        previousDate: '',
        priceDiff: null,
        priceDiffPct: null,
        wasPendingStore: false,
        selected: false
      };
    }

    if (!matchedItem) {
      return {
        ...rowInput,
        matchedItemId: '__NEW__',
        matchedItemName: '',
        suggestionType: 'new_product',
        needsClarification: false,
        userConfirmed,
        clarificationQuestion: '',
        possibleInterpretations,
        previousPrice: null,
        previousQty: null,
        previousDate: '',
        priceDiff: null,
        priceDiffPct: null,
        wasPendingStore: false,
        selected: rowInput.selected !== undefined ? rowInput.selected : true
      };
    }

    const existingStores = Array.isArray(matchedItem.stores) ? matchedItem.stores : [];
    const sameStoreEntries = existingStores.filter(
      s => s && String(s.storeName || '').toLowerCase().trim() === normStore
    );

    let matchedStoreEntry = null;
    if (sameStoreEntries.length > 0) {
      matchedStoreEntry =
        sameStoreEntries.find(s => normVar && normalizeString(s.variety || '') === normVar) ||
        sameStoreEntries.find(s => {
          const sv = normalizeString(s.variety || '');
          return normVar && sv && (sv.includes(normVar) || normVar.includes(sv));
        }) ||
        sameStoreEntries[0];
    }

    const wasPendingStore = (Array.isArray(matchedItem.pendingStores) ? matchedItem.pendingStores : []).some(
      ps => ps && String(ps.storeName || '').toLowerCase().trim() === normStore
    );

    if (matchedStoreEntry) {
      const prevPrice = safeNumber(matchedStoreEntry.price, 0);
      const prevQty = Math.max(1, safeNumber(matchedStoreEntry.quantity, 1));
      const diff = newPrice - prevPrice;
      const pct = prevPrice > 0 ? (diff / prevPrice) * 100 : 0;
      const isPriceChanged = Math.abs(diff) >= 0.5;

      return {
        ...rowInput,
        matchedItemId: matchedItem.id,
        matchedItemName: matchedItem.name,
        suggestionType: isPriceChanged ? 'price_changed' : 'same_price',
        needsClarification: false,
        userConfirmed: true,
        clarificationQuestion: '',
        possibleInterpretations,
        previousPrice: prevPrice,
        previousQty: prevQty,
        previousDate: matchedStoreEntry.updatedAt || '',
        priceDiff: diff,
        priceDiffPct: pct,
        wasPendingStore,
        selected: rowInput.selected !== undefined ? rowInput.selected : isPriceChanged
      };
    }

    return {
      ...rowInput,
      matchedItemId: matchedItem.id,
      matchedItemName: matchedItem.name,
      suggestionType: 'new_store',
      needsClarification: false,
      userConfirmed: true,
      clarificationQuestion: '',
      possibleInterpretations,
      previousPrice: null,
      previousQty: null,
      previousDate: '',
      priceDiff: null,
      priceDiffPct: null,
      wasPendingStore,
      selected: rowInput.selected !== undefined ? rowInput.selected : true
    };
  };

  const handleReceiptPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setReceiptScanMode('receipt');
      setReceiptMarkBought(true);
      setIsReceiptScannerOpen(true);
      setIsExploringStores(false);
      setIsStoreVisitOpen(false);
      setIsShoppingListOpen(false);
      setIsMissingInStoreOpen(false);
      setIsAddingItem(false);
      setIsScanningReceipt(true);
      showToast('info', '🧾 Leyendo Ticket con IA', 'Extrayendo tienda, productos y comparando contra tus precios registrados...');

      const { dataUrl, base64, mimeType } = await compressImage(file, 1000, 0.8);
      setReceiptImage(dataUrl);

      const safeCatalog = sanitizeHouseholdList(householdItems);
      const parsed = await analyzeReceiptImage(base64, mimeType, geminiApiKey, safeCatalog);

      const detectedStore = parsed.storeDetected ? String(parsed.storeName || '').trim() : '';
      const missingStore = !detectedStore;
      setReceiptStoreName(detectedStore);
      setReceiptStoreNeedsPrompt(missingStore);
      setReceiptStoreHint(missingStore ? 'No se vio el nombre de la tienda en el ticket. Elígela o escríbela abajo.' : '');
      setReceiptDate(parsed.purchaseDate || getLocalDateString());
      setReceiptSummaryNote(parsed.summaryNote || '');

      const evaluatedRows = (parsed.items || []).map((raw, idx) =>
        evaluateReceiptRow(
          {
            id: raw.id || `rcpt-${Date.now()}-${idx}`,
            rawTicketText: raw.rawTicketText || raw.name,
            name: raw.name || 'Producto',
            variety: raw.variety || '',
            category: raw.category || 'Despensa',
            price: raw.price || '',
            quantity: raw.quantity || 1,
            unitLabel: raw.unitLabel || 'pza',
            promoNote: '',
            matchedItemId: raw.matchedExistingId || null,
            confidence: raw.confidence || 'medium',
            needsClarification: Boolean(raw.needsClarification),
            clarificationQuestion: raw.clarificationQuestion || '',
            possibleInterpretations: Array.isArray(raw.possibleInterpretations) ? raw.possibleInterpretations : [],
            userConfirmed: false
          },
          detectedStore,
          safeCatalog
        )
      );

      // Put doubtful/ambiguous code rows first so the user resolves them immediately
      evaluatedRows.sort((a, b) => (b.needsClarification ? 1 : 0) - (a.needsClarification ? 1 : 0));
      setReceiptRows(evaluatedRows);

      const doubtCount = evaluatedRows.filter(r => r.needsClarification).length;
      const changedCount = evaluatedRows.filter(r => r.suggestionType === 'price_changed').length;
      const newStoreCount = evaluatedRows.filter(r => r.suggestionType === 'new_store').length;
      const newProdCount = evaluatedRows.filter(r => r.suggestionType === 'new_product').length;

      if (missingStore) {
        setTimeout(() => receiptStoreInputRef.current?.focus(), 180);
        showToast(
          'warning',
          '🏪 ¿De qué tienda es este ticket?',
          `Detecté ${evaluatedRows.length} producto(s), pero no vi el nombre de la tienda. Elígela o escríbela para comparar y guardar.`
        );
      } else if (evaluatedRows.length > 0) {
        showToast(
          doubtCount > 0 ? 'warning' : 'success',
          doubtCount > 0 ? `🧾 Ticket de ${detectedStore} — ${doubtCount} duda(s) por confirmar` : `🧾 Ticket de ${detectedStore} Analizado`,
          doubtCount > 0
            ? `${doubtCount} código(s)/producto(s) dudoso(s) NO se subirán hasta que los confirmes. Además: ${changedCount} precio(s), ${newStoreCount} tienda(s), ${newProdCount} nuevo(s).`
            : `${changedCount} precio(s) actualizado(s), ${newStoreCount} nueva(s) tienda(s) y ${newProdCount} producto(s) nuevo(s) sugerido(s).`
        );
      } else {
        showToast('info', 'Ticket Cargado', parsed.summaryNote || 'Puedes añadir renglones del ticket manualmente abajo.');
      }
    } catch (err) {
      console.error('Receipt scan error:', err);
      showToast('error', 'Error al Leer Ticket', err.message || 'No se pudo procesar la foto del ticket.');
    } finally {
      setIsScanningReceipt(false);
      e.target.value = '';
    }
  };

  const handlePriceTagPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setReceiptScanMode('price_tag');
      setReceiptMarkBought(false);
      setIsReceiptScannerOpen(true);
      setIsExploringStores(false);
      setIsStoreVisitOpen(false);
      setIsShoppingListOpen(false);
      setIsMissingInStoreOpen(false);
      setIsAddingItem(false);
      setIsScanningReceipt(true);
      showToast('info', '🏷️ Leyendo Foto de Precio con IA', 'Detectando producto(s), precio, presentación y tienda...');

      const { dataUrl, base64, mimeType } = await compressImage(file, 1000, 0.8);
      setReceiptImage(dataUrl);

      const safeCatalog = sanitizeHouseholdList(householdItems);
      const parsed = await analyzePriceTagImage(base64, mimeType, geminiApiKey, safeCatalog);

      const detectedStore = parsed.storeDetected ? String(parsed.storeName || '').trim() : '';
      const missingStore = !detectedStore;
      setReceiptStoreName(detectedStore);
      setReceiptStoreNeedsPrompt(missingStore);
      setReceiptStoreHint(parsed.storeHint || (missingStore ? 'No se vio la tienda en la etiqueta del precio.' : ''));
      setReceiptDate(parsed.purchaseDate || getLocalDateString());
      setReceiptSummaryNote(parsed.summaryNote || '');

      const evaluatedRows = (parsed.items || []).map((raw, idx) =>
        evaluateReceiptRow(
          {
            id: raw.id || `ptag-${Date.now()}-${idx}`,
            rawTicketText: raw.rawTicketText || raw.name,
            name: raw.name || 'Producto',
            variety: raw.variety || '',
            category: raw.category || 'Despensa',
            price: raw.price || '',
            quantity: raw.quantity || 1,
            unitLabel: raw.unitLabel || 'pza',
            promoNote: raw.promoNote || '',
            matchedItemId: raw.matchedExistingId || null,
            confidence: raw.confidence || 'medium',
            needsClarification: Boolean(raw.needsClarification),
            clarificationQuestion: raw.clarificationQuestion || '',
            possibleInterpretations: Array.isArray(raw.possibleInterpretations) ? raw.possibleInterpretations : [],
            userConfirmed: false
          },
          detectedStore,
          safeCatalog
        )
      );

      evaluatedRows.sort((a, b) => (b.needsClarification ? 1 : 0) - (a.needsClarification ? 1 : 0));
      setReceiptRows(evaluatedRows);

      const doubtCount = evaluatedRows.filter(r => r.needsClarification).length;
      const changedCount = evaluatedRows.filter(r => r.suggestionType === 'price_changed').length;
      const newStoreCount = evaluatedRows.filter(r => r.suggestionType === 'new_store').length;
      const newProdCount = evaluatedRows.filter(r => r.suggestionType === 'new_product').length;

      if (missingStore) {
        setTimeout(() => receiptStoreInputRef.current?.focus(), 180);
        showToast(
          'warning',
          '🏪 ¿En qué tienda tomaste esta foto?',
          evaluatedRows.length > 0
            ? `Leí ${evaluatedRows.length} precio(s), pero no se ve la tienda en la foto. Elige o escribe la tienda para agregarlo.`
            : 'No se vio la tienda en la foto. Elige la tienda y agrega el precio manualmente abajo.'
        );
      } else if (evaluatedRows.length > 0) {
        showToast(
          doubtCount > 0 ? 'warning' : 'success',
          `🏷️ Precio(s) de ${detectedStore} detectado(s)`,
          `${changedCount} precio(s) actualizado(s), ${newStoreCount} nueva(s) tienda(s) y ${newProdCount} producto(s) nuevo(s) listo(s) para agregar.`
        );
      } else {
        showToast('info', 'Foto de Precio Cargada', parsed.summaryNote || 'Puedes añadir el producto y precio manualmente abajo.');
      }
    } catch (err) {
      console.error('Price tag scan error:', err);
      showToast('error', 'Error al Leer Foto de Precio', err.message || 'No se pudo procesar la imagen.');
    } finally {
      setIsScanningReceipt(false);
      e.target.value = '';
    }
  };

  const handleUpdateReceiptStoreName = (nextStore) => {
    setReceiptStoreName(nextStore);
    if (String(nextStore || '').trim().length >= 2) {
      setReceiptStoreNeedsPrompt(false);
    }
    const safeCatalog = sanitizeHouseholdList(householdItems);
    setReceiptRows(prev =>
      prev.map(row => evaluateReceiptRow({ ...row, selected: row.needsClarification ? false : undefined }, nextStore, safeCatalog))
    );
  };

  const handleUpdateReceiptRowField = (rowId, patch) => {
    const safeCatalog = sanitizeHouseholdList(householdItems);
    setReceiptRows(prev =>
      prev.map(row => {
        if (row.id !== rowId) return row;
        const merged = { ...row, ...patch };
        // Linking to an existing product resolves ambiguity immediately
        if ('matchedItemId' in patch && patch.matchedItemId && patch.matchedItemId !== '__NEW__') {
          const linked = safeCatalog.find(it => it && it.id === patch.matchedItemId);
          merged.userConfirmed = true;
          merged.needsClarification = false;
          if (linked && (!merged.name || isCrypticReceiptProductName(merged.name, merged.rawTicketText))) {
            merged.name = linked.name;
          }
          merged.selected = true;
          return evaluateReceiptRow(merged, receiptStoreName, safeCatalog);
        }
        if ('matchedItemId' in patch || 'price' in patch || 'quantity' in patch || 'variety' in patch || 'userConfirmed' in patch) {
          return evaluateReceiptRow(merged, receiptStoreName, safeCatalog);
        }
        return merged;
      })
    );
  };

  const handleConfirmReceiptRowName = (rowId, chosenName = null) => {
    const safeCatalog = sanitizeHouseholdList(householdItems);
    const target = receiptRows.find(r => r.id === rowId);
    if (!target) return;
    const finalName = String(chosenName !== null ? chosenName : target.name || '').trim();
    if (!finalName || finalName.length < 2) {
      showToast('warning', 'Escribe el Producto', 'Escribe un nombre entendible para este artículo del ticket antes de confirmarlo.');
      return;
    }
    if (isCrypticReceiptProductName(finalName, target.rawTicketText) && chosenName === null) {
      showToast('warning', 'Aún parece un código', `"${finalName}" todavía parece un código o abreviatura. Escribe el nombre real del producto para que tenga sentido al revisarlo después.`);
      return;
    }
    setReceiptRows(prev =>
      prev.map(row => {
        if (row.id !== rowId) return row;
        // Also see if the clarified name matches an existing product in the catalog!
        const simCandidates = findSimilarHouseholdItems(finalName, safeCatalog, 1);
        const autoMatchId = simCandidates.length > 0 && simCandidates[0].score >= 0.65 ? simCandidates[0].item.id : '__NEW__';
        return evaluateReceiptRow(
          {
            ...row,
            name: finalName,
            matchedItemId: autoMatchId,
            userConfirmed: true,
            needsClarification: false,
            selected: true
          },
          receiptStoreName,
          safeCatalog
        );
      })
    );
    showToast('success', '✅ Producto Confirmado', `"${finalName}" quedó aclarado y listo para aplicarse al comparador.`);
  };

  const handleAddManualReceiptRow = () => {
    const safeCatalog = sanitizeHouseholdList(householdItems);
    const blank = evaluateReceiptRow(
      {
        id: `rcpt-manual-${Date.now()}`,
        rawTicketText: 'Agregado manual del ticket',
        name: '',
        variety: '',
        category: 'Despensa',
        price: '',
        quantity: 1,
        unitLabel: 'pza',
        matchedItemId: '__NEW__',
        userConfirmed: true,
        needsClarification: false,
        selected: true
      },
      receiptStoreName || 'Supermercado',
      safeCatalog
    );
    setReceiptRows(prev => [...prev, blank]);
  };

  const handleApplySingleReceiptRow = (row) => {
    if (!row) return;
    if (row.needsClarification) {
      showToast('warning', 'Confirma el producto primero', 'Escribe el nombre real o vincúlalo con uno existente antes de guardarlo.');
      return;
    }
    const cleanName = String(row.name || '').trim();
    const p = safeNumber(row.price, 0);
    if (!cleanName || p <= 0) {
      showToast('warning', 'Datos incompletos', 'Asegúrate de que tenga nombre y precio válido mayor a $0.');
      return;
    }

    const cleanStore = String(receiptStoreName || '').trim();
    if (!cleanStore) {
      setReceiptStoreNeedsPrompt(true);
      setTimeout(() => receiptStoreInputRef.current?.focus(), 60);
      showToast('warning', '🏪 ¿De qué tienda es este precio?', 'Primero elige o escribe la tienda arriba para guardar este precio.');
      return;
    }
    const normStore = cleanStore.toLowerCase();
    const sourceLabel = receiptScanMode === 'price_tag' ? 'foto de precio' : 'ticket';
    const targetDate = receiptDate || getLocalDateString();
    const q = Math.max(1, safeNumber(row.quantity, 1));
    const varStr = String(row.variety || '').trim();
    const storeEntry = {
      storeName: cleanStore,
      variety: varStr,
      price: p,
      quantity: q,
      unitPrice: q > 0 ? p / q : 0,
      updatedAt: targetDate
    };

    let actionLabel = 'agregado como producto nuevo';

    setHouseholdItems(prev => {
      let nextList = sanitizeHouseholdList(prev);

      if (row.matchedItemId && row.matchedItemId !== '__NEW__') {
        const targetIdx = nextList.findIndex(it => it && it.id === row.matchedItemId);
        if (targetIdx >= 0) {
          const targetItem = nextList[targetIdx];
          const currentStores = Array.isArray(targetItem.stores) ? targetItem.stores : [];
          const hadSameStore = currentStores.some(
            s => s && String(s.storeName || '').toLowerCase().trim() === normStore
          );
          const filteredStores = currentStores.filter(s => {
            if (!s) return false;
            const sameSt = String(s.storeName || '').toLowerCase().trim() === normStore;
            if (!sameSt) return true;
            if (varStr && s.variety && normalizeString(s.variety) !== normalizeString(varStr)) {
              return true;
            }
            return false;
          });
          const updatedStores = [...filteredStores, storeEntry];
          const updatedPending = (Array.isArray(targetItem.pendingStores) ? targetItem.pendingStores : []).filter(
            ps => ps && String(ps.storeName || '').toLowerCase().trim() !== normStore
          );
          const updatedSubproducts = Array.from(
            new Set([...(Array.isArray(targetItem.subproducts) ? targetItem.subproducts : []), ...(varStr ? [varStr] : [])])
          );
          let nextVerdict = targetItem.repurchaseVerdict;
          if (receiptMarkBought && (nextVerdict === 'need_to_buy' || nextVerdict === 'running_low')) {
            nextVerdict = 'yes';
          }
          nextList[targetIdx] = sanitizeHouseholdItem({
            ...targetItem,
            stores: updatedStores,
            pendingStores: updatedPending,
            subproducts: updatedSubproducts,
            preferredStore: targetItem.preferredStore || cleanStore,
            repurchaseVerdict: nextVerdict
          });
          actionLabel = hadSameStore ? `precio actualizado en ${cleanStore}` : `tienda ${cleanStore} agregada`;
        }
      } else {
        const created = sanitizeHouseholdItem({
          id: `item-rcpt-${Date.now()}`,
          name: cleanName,
          category: row.category || 'Despensa',
          stores: [storeEntry],
          pendingStores: [],
          subproducts: varStr ? [varStr] : [],
          preferredStore: cleanStore,
          repurchaseVerdict: 'yes',
          notes: [
            row.promoNote ? `🏷️ ${row.promoNote}` : '',
            row.rawTicketText && row.rawTicketText !== cleanName
              ? `Agregado desde ${sourceLabel} de ${cleanStore} (${row.rawTicketText}).`
              : `Agregado desde ${sourceLabel} de ${cleanStore}.`
          ].filter(Boolean).join(' • ')
        });
        if (created) {
          nextList = [created, ...nextList];
        }
      }

      try {
        localStorage.setItem('aura-household', JSON.stringify(nextList));
        localStorage.setItem('aura-last-updated', Date.now().toString());
      } catch (e) {
        console.warn('Could not persist single receipt row immediately:', e);
      }
      return nextList;
    });

    setReceiptRows(prev => prev.filter(r => r.id !== row.id));
    showToast('success', receiptScanMode === 'price_tag' ? '🏷️ Precio Guardado' : '✅ Guardado del Ticket', `"${cleanName}" (${actionLabel}).`);
  };

  const handleApplyReceiptSuggestions = () => {
    const unconfirmedSelected = receiptRows.filter(r => r.selected && r.needsClarification);
    if (unconfirmedSelected.length > 0) {
      showToast(
        'warning',
        'Confirma los productos con duda',
        'Hay productos con códigos/abreviaturas sin confirmar. Escribe su nombre real o vincúlalos antes de guardarlos.'
      );
      return;
    }

    const selectedRows = receiptRows.filter(
      r => r.selected && !r.needsClarification && String(r.name || '').trim() && safeNumber(r.price, 0) > 0
    );
    if (selectedRows.length === 0) {
      showToast('warning', 'Sin Cambios Confirmados', 'Confirma o selecciona al menos un producto claro con nombre y precio válido para aplicar.');
      return;
    }

    const remainingDoubts = receiptRows.filter(r => r.needsClarification);

    const cleanStore = String(receiptStoreName || '').trim();
    if (!cleanStore) {
      setReceiptStoreNeedsPrompt(true);
      setTimeout(() => receiptStoreInputRef.current?.focus(), 60);
      showToast('warning', '🏪 ¿De qué tienda es este precio?', 'Primero elige o escribe la tienda arriba para guardar este precio.');
      return;
    }
    const normStore = cleanStore.toLowerCase();
    const sourceLabel = receiptScanMode === 'price_tag' ? 'foto de precio' : 'ticket';
    const targetDate = receiptDate || getLocalDateString();

    let updatedPricesCount = 0;
    let addedStoresCount = 0;
    let createdProductsCount = 0;

    setHouseholdItems(prev => {
      let nextList = sanitizeHouseholdList(prev);

      selectedRows.forEach((row, idx) => {
        const p = safeNumber(row.price, 0);
        const q = Math.max(1, safeNumber(row.quantity, 1));
        const varStr = String(row.variety || '').trim();
        const storeEntry = {
          storeName: cleanStore,
          variety: varStr,
          price: p,
          quantity: q,
          unitPrice: q > 0 ? p / q : 0,
          updatedAt: targetDate
        };

        if (row.matchedItemId && row.matchedItemId !== '__NEW__') {
          const targetIdx = nextList.findIndex(it => it && it.id === row.matchedItemId);
          if (targetIdx >= 0) {
            const targetItem = nextList[targetIdx];
            const currentStores = Array.isArray(targetItem.stores) ? targetItem.stores : [];
            const hadSameStore = currentStores.some(
              s => s && String(s.storeName || '').toLowerCase().trim() === normStore
            );
            const filteredStores = currentStores.filter(s => {
              if (!s) return false;
              const sameSt = String(s.storeName || '').toLowerCase().trim() === normStore;
              if (!sameSt) return true;
              if (varStr && s.variety && normalizeString(s.variety) !== normalizeString(varStr)) {
                return true;
              }
              return false;
            });
            const updatedStores = [...filteredStores, storeEntry];
            const updatedPending = (Array.isArray(targetItem.pendingStores) ? targetItem.pendingStores : []).filter(
              ps => ps && String(ps.storeName || '').toLowerCase().trim() !== normStore
            );
            const updatedSubproducts = Array.from(
              new Set([...(Array.isArray(targetItem.subproducts) ? targetItem.subproducts : []), ...(varStr ? [varStr] : [])])
            );

            let nextVerdict = targetItem.repurchaseVerdict;
            if (receiptMarkBought && (nextVerdict === 'need_to_buy' || nextVerdict === 'running_low')) {
              nextVerdict = 'yes';
            }

            nextList[targetIdx] = sanitizeHouseholdItem({
              ...targetItem,
              stores: updatedStores,
              pendingStores: updatedPending,
              subproducts: updatedSubproducts,
              preferredStore: targetItem.preferredStore || cleanStore,
              repurchaseVerdict: nextVerdict
            });

            if (hadSameStore) updatedPricesCount += 1;
            else addedStoresCount += 1;
            return;
          }
        }

        // Create new product in comparator
        const created = sanitizeHouseholdItem({
          id: `item-rcpt-${Date.now()}-${idx}`,
          name: String(row.name || '').trim(),
          category: row.category || 'Despensa',
          stores: [storeEntry],
          pendingStores: [],
          subproducts: varStr ? [varStr] : [],
          preferredStore: cleanStore,
          repurchaseVerdict: 'yes',
          notes: [
            row.promoNote ? `🏷️ ${row.promoNote}` : '',
            row.rawTicketText && row.rawTicketText !== row.name
              ? `Agregado desde ${sourceLabel} de ${cleanStore} (${row.rawTicketText}).`
              : `Agregado desde ${sourceLabel} de ${cleanStore}.`
          ].filter(Boolean).join(' • ')
        });
        if (created) {
          nextList = [created, ...nextList];
          createdProductsCount += 1;
        }
      });

      try {
        localStorage.setItem('aura-household', JSON.stringify(nextList));
        localStorage.setItem('aura-last-updated', Date.now().toString());
      } catch (e) {
        console.warn('Could not persist receipt updates immediately:', e);
      }
      return nextList;
    });

    const parts = [];
    if (updatedPricesCount > 0) parts.push(`${updatedPricesCount} precio(s) actualizado(s)`);
    if (addedStoresCount > 0) parts.push(`${addedStoresCount} tienda(s) agregada(s)`);
    if (createdProductsCount > 0) parts.push(`${createdProductsCount} producto(s) nuevo(s)`);

    showToast(
      'success',
      receiptScanMode === 'price_tag' ? '🏷️ Precios Agregados al Comparador' : '🧾 Ticket Aplicado al Comparador',
      remainingDoubts.length > 0
        ? `${parts.join(' • ')}. Quedan ${remainingDoubts.length} renglón(es) con duda sin subir por si quieres aclararlos o descartarlos.`
        : (parts.join(' • ') || 'Cambios guardados.')
    );
    if (remainingDoubts.length > 0) {
      setReceiptRows(remainingDoubts);
    } else {
      setIsReceiptScannerOpen(false);
      setReceiptRows([]);
      setReceiptImage('');
      setReceiptSummaryNote('');
    }
  };

  // Open Store & Equivalent Suggestions Explorer
  const handleOpenStoreExplorer = async (item = null) => {
    setIsExploringStores(true);
    setIsStoreVisitOpen(false);
    setIsAddingItem(false);
    setIsExplorerProductPickerOpen(false);

    if (item) {
      setExplorerTargetItem(item);
      setExplorerQuery(item.name || '');
      setExplorerCategory(item.category || 'All');
      try {
        setIsLoadingSuggestions(true);
        const existingStores = (item.stores || []).map(s => s.storeName).filter(Boolean);
        const res = await suggestStoresAndEquivalents(item.name, item.category, existingStores, geminiApiKey);
        setStoreSuggestionsResult(res);
      } catch (err) {
        console.warn('Suggestion error:', err);
      } finally {
        setIsLoadingSuggestions(false);
      }
    } else {
      setExplorerTargetItem(null);
      if (!explorerQuery && searchTerm) {
        setExplorerQuery(searchTerm);
      }
    }
  };

  // Handle Category Change inside Store Explorer so it filters registered products AND updates suggestions
  const handleExplorerCategoryChange = async (newCategory) => {
    setExplorerCategory(newCategory);

    // If a registered product from another category was previously selected, clear it and show the picker for the new category
    if (
      newCategory !== 'All' &&
      explorerTargetItem &&
      explorerTargetItem.category &&
      explorerTargetItem.category !== newCategory
    ) {
      setExplorerTargetItem(null);
      setExplorerQuery('');
      setStoreSuggestionsResult(null);
      setIsExplorerProductPickerOpen(true);
      return;
    }

    // If there is a custom query and results are already open, refresh suggestions for the new category immediately
    const q = explorerQuery.trim();
    if (q && storeSuggestionsResult) {
      try {
        setIsLoadingSuggestions(true);
        const existingStores = explorerTargetItem
          ? (explorerTargetItem.stores || []).map(s => s.storeName).filter(Boolean)
          : [];
        const effectiveCat = newCategory === 'All' ? (explorerTargetItem?.category || '') : newCategory;
        const res = await suggestStoresAndEquivalents(q, effectiveCat, existingStores, geminiApiKey);
        setStoreSuggestionsResult(res);
      } catch (err) {
        console.warn('Category refresh error:', err);
      } finally {
        setIsLoadingSuggestions(false);
      }
    } else {
      // Otherwise open the product picker filtered to this category so the user sees the change right away
      setIsExplorerProductPickerOpen(true);
    }
  };

  const handleSearchStoreSuggestions = async (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const q = explorerQuery.trim();
    if (!q) {
      showToast('warning', 'Escribe un producto', 'Ingresa el nombre del producto o elígelo del buscador de tus productos registrados.');
      setIsExplorerProductPickerOpen(true);
      return;
    }

    setIsExplorerProductPickerOpen(false);
    try {
      setIsLoadingSuggestions(true);
      const simMatches = findSimilarHouseholdItems(q, householdItems, 1);
      const matchedItem = simMatches.length > 0 && simMatches[0].score >= 120 ? simMatches[0].item : null;
      setExplorerTargetItem(matchedItem);

      const existingStores = matchedItem
        ? (matchedItem.stores || []).map(s => s.storeName).filter(Boolean)
        : [];
      const effectiveCat = explorerCategory === 'All'
        ? (matchedItem?.category || '')
        : explorerCategory;
      const res = await suggestStoresAndEquivalents(q, effectiveCat, existingStores, geminiApiKey);
      setStoreSuggestionsResult(res);
    } catch (err) {
      showToast('warning', 'Aviso de Búsqueda', err.message || 'No se pudieron obtener sugerencias.');
    } finally {
      setIsLoadingSuggestions(false);
    }
  };

  // Select a suggested possible product (e.g. "Papel Higiénico (Paquete 32 - 40 rollos)" when typing "papel")
  const handleSelectPossibleProduct = async (prodSuggestion) => {
    if (!prodSuggestion || !prodSuggestion.name) return;
    const prodName = prodSuggestion.name;
    const prodCat = prodSuggestion.category || 'Despensa';

    setIsExploringStores(true);
    setIsStoreVisitOpen(false);
    setIsAddingItem(false);
    setIsExplorerProductPickerOpen(false);
    setExplorerQuery(prodName);
    setExplorerCategory(prodCat);

    const simMatches = findSimilarHouseholdItems(prodName, householdItems, 1);
    const matchedItem = simMatches.length > 0 && simMatches[0].score >= 120 ? simMatches[0].item : null;
    setExplorerTargetItem(matchedItem);

    // Immediately show instant suggestions and refine with AI if key is present
    setStoreSuggestionsResult(generateFallbackStoreSuggestions(prodName, prodCat));
    try {
      setIsLoadingSuggestions(true);
      const existingStores = matchedItem
        ? (matchedItem.stores || []).map(s => s.storeName).filter(Boolean)
        : [];
      const res = await suggestStoresAndEquivalents(prodName, prodCat, existingStores, geminiApiKey);
      setStoreSuggestionsResult(res);
    } catch (err) {
      console.warn('Suggestion error:', err);
    } finally {
      setIsLoadingSuggestions(false);
    }
  };

  // Add a store to "Pending Verification" (pendingStores) on an existing item or create the item for verification
  const handleAddPendingStore = (storeName, suggestedVariety = '', reason = '', explicitItem = null, fallbackProductName = '', fallbackCategory = 'Despensa') => {
    const cleanStore = String(storeName || '').trim();
    if (!cleanStore) return;
    const today = getLocalDateString();

    const target = explicitItem || explorerTargetItem || (
      fallbackProductName ? findSimilarHouseholdItems(fallbackProductName, householdItems, 1)?.[0]?.item : null
    );

    if (target && target.id) {
      setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
        if (item && item.id === target.id) {
          const currentPending = Array.isArray(item.pendingStores) ? item.pendingStores : [];
          const existsIdx = currentPending.findIndex(
            ps => ps.storeName?.toLowerCase().trim() === cleanStore.toLowerCase()
          );
          const newEntry = {
            storeName: cleanStore,
            suggestedVariety: String(suggestedVariety || '').trim(),
            reason: String(reason || '').trim(),
            addedAt: today
          };
          const updatedPending = existsIdx >= 0
            ? currentPending.map((ps, i) => (i === existsIdx ? newEntry : ps))
            : [...currentPending, newEntry];
          return {
            ...item,
            pendingStores: updatedPending
          };
        }
        return item;
      }));
      showToast('success', '📌 Anotado para Verificar', `Se agregó "${cleanStore}" a la lista de búsqueda de "${target.name}".`);
    } else {
      // Create a new product card with 0 prices and this pending store so the user has it in their store checklist
      const prodName = String(fallbackProductName || explorerQuery || 'Producto por verificar').trim();
      const newItem = sanitizeHouseholdItem({
        id: 'item-' + Date.now(),
        name: prodName,
        category: fallbackCategory || explorerCategory || 'Despensa',
        stores: [],
        pendingStores: [
          {
            storeName: cleanStore,
            suggestedVariety: String(suggestedVariety || '').trim(),
            reason: String(reason || '').trim(),
            addedAt: today
          }
        ],
        repurchaseVerdict: 'maybe',
        notes: suggestedVariety ? `Equivalente sugerido a buscar: ${suggestedVariety}` : ''
      });
      if (newItem) {
        setHouseholdItems(prev => [...(Array.isArray(prev) ? prev : []), newItem]);
        setExplorerTargetItem(newItem);
        showToast('success', '📌 Producto y Tienda Anotados', `Se creó "${prodName}" en tu lista para ir a verificar el precio en ${cleanStore}.`);
      }
    }
  };

  const handleRemovePendingStore = (itemId, storeName) => {
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        const currentPending = Array.isArray(item.pendingStores) ? item.pendingStores : [];
        return {
          ...item,
          pendingStores: currentPending.filter(
            ps => ps.storeName?.toLowerCase().trim() !== String(storeName || '').toLowerCase().trim()
          )
        };
      }
      return item;
    }));
    showToast('info', 'Verificación Removida', `Se quitó ${storeName} de pendientes por verificar.`);
  };

  // Quick add a product to verify inside the currently selected store in Store Visit Mode
  const handleAddQuickPendingToStore = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const cleanProd = quickPendingProductName.trim();
    if (!cleanProd || !selectedVisitStore) return;

    const matches = findSimilarHouseholdItems(cleanProd, householdItems, 1);
    const matchedItem = matches.length > 0 ? matches[0].item : null;

    handleAddPendingStore(
      selectedVisitStore,
      quickPendingVarietyName.trim(),
      'Agregado manualmente a la lista de búsqueda de la tienda',
      matchedItem,
      cleanProd,
      'Despensa'
    );
    setQuickPendingProductName('');
    setQuickPendingVarietyName('');
  };

  // Open the In-Store Live Price Evaluator & Comparator modal
  const handleOpenInStoreChecker = ({
    item = null,
    storeName = '',
    variety = '',
    price = '',
    quantity = ''
  } = {}) => {
    const effectiveStore = storeName || (isStoreVisitOpen ? selectedVisitStore : 'Costco');
    const pendingForStore = item && Array.isArray(item.pendingStores)
      ? item.pendingStores.find(ps => ps.storeName?.toLowerCase().trim() === effectiveStore.toLowerCase().trim())
      : null;
    const existingStoreEntry = item && Array.isArray(item.stores)
      ? item.stores.find(s => s.storeName?.toLowerCase().trim() === effectiveStore.toLowerCase().trim())
      : null;

    const initialVariety = variety || pendingForStore?.suggestedVariety || existingStoreEntry?.variety || item?.favoriteVariety || '';
    const existingOp = (item && initialVariety) ? item.varietyOpinions?.[initialVariety] : null;

    setInStoreChecker({
      targetItem: item || null,
      productName: item?.name || '',
      category: item?.category || 'Despensa',
      storeName: effectiveStore,
      variety: initialVariety,
      price: price !== '' ? String(price) : (existingStoreEntry?.price ? String(existingStoreEntry.price) : ''),
      quantity: quantity !== '' ? String(quantity) : (existingStoreEntry?.quantity ? String(existingStoreEntry.quantity) : '1'),
      rating: existingOp?.rating || 'liked',
      opinion: existingOp?.opinion || '',
      isFavorite: Boolean(item && initialVariety && item.favoriteVariety === initialVariety)
    });
  };

  // Save decision from the In-Store Live Price Evaluator ("Comprar ahora y guardar" vs "Solo guardar precio en comparador")
  const handleSaveInStoreDecision = (buyDecision = 'save_only') => {
    if (!inStoreChecker) return;
    const cleanStore = String(inStoreChecker.storeName || '').trim() || 'Tienda';
    const cleanProd = String(inStoreChecker.productName || inStoreChecker.targetItem?.name || '').trim();
    const cleanVar = String(inStoreChecker.variety || '').trim();
    const p = safeNumber(inStoreChecker.price, 0);
    const q = safeNumber(inStoreChecker.quantity, 1);

    if (!cleanProd) {
      showToast('warning', 'Falta Nombre', 'Indica el nombre del producto que estás cotizando.');
      return;
    }
    if (p <= 0 || q <= 0) {
      showToast('warning', 'Falta Precio o Cantidad', 'Ingresa el precio y la cantidad que ves en la tienda.');
      return;
    }

    const today = getLocalDateString();
    const newStoreObj = {
      storeName: cleanStore,
      variety: cleanVar,
      price: p,
      quantity: q,
      unitPrice: p / q,
      updatedAt: today
    };

    // Find target item (either explicit or matched by name)
    let target = inStoreChecker.targetItem;
    if (!target) {
      const sim = findSimilarHouseholdItems(cleanProd, householdItems, 1);
      if (sim.length > 0 && sim[0].score >= 150) {
        target = sim[0].item;
      }
    }

    if (target && target.id) {
      setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
        if (item && item.id === target.id) {
          const currentStores = (Array.isArray(item.stores) ? item.stores : []).filter(s => s && typeof s === 'object');
          const filteredStores = currentStores.filter(
            s => !(s.storeName?.toLowerCase().trim() === cleanStore.toLowerCase() &&
                   (s.variety || '').toLowerCase().trim() === cleanVar.toLowerCase())
          );
          const updatedStores = [...filteredStores, newStoreObj];
          const updatedSubproducts = Array.from(new Set([
            ...(Array.isArray(item.subproducts) ? item.subproducts : []),
            ...updatedStores.map(s => s.variety).filter(Boolean)
          ]));

          // Remove this store from pendingStores now that the price has been verified!
          const updatedPending = (Array.isArray(item.pendingStores) ? item.pendingStores : []).filter(
            ps => ps.storeName?.toLowerCase().trim() !== cleanStore.toLowerCase()
          );

          const updatedOpinions = { ...(item.varietyOpinions || {}) };
          let updatedFavorite = item.favoriteVariety || '';
          if (cleanVar && (inStoreChecker.opinion || inStoreChecker.rating || inStoreChecker.isFavorite)) {
            updatedOpinions[cleanVar] = {
              opinion: String(inStoreChecker.opinion || updatedOpinions[cleanVar]?.opinion || '').trim(),
              rating: inStoreChecker.rating || updatedOpinions[cleanVar]?.rating || 'liked',
              isFavorite: Boolean(inStoreChecker.isFavorite || updatedOpinions[cleanVar]?.isFavorite)
            };
            if (inStoreChecker.isFavorite) {
              updatedFavorite = cleanVar;
            }
          }

          return {
            ...item,
            stores: updatedStores,
            pendingStores: updatedPending,
            subproducts: updatedSubproducts,
            preferredStore: item.preferredStore || cleanStore,
            repurchaseVerdict: buyDecision === 'bought' ? 'yes' : item.repurchaseVerdict,
            varietyOpinions: updatedOpinions,
            favoriteVariety: updatedFavorite
          };
        }
        return item;
      }));

      showToast(
        'success',
        buyDecision === 'bought' ? '🛒 ¡Comprado y Precio Actualizado!' : '💾 Precio Verificado y Guardado',
        buyDecision === 'bought'
          ? `Se registró "${target.name}" en ${cleanStore} ($${p.toFixed(2)}) con fecha de hoy y se marcó como "Ya tengo".`
          : `Se guardó el precio de ${cleanStore} ($${p.toFixed(2)}) en "${target.name}" para futuras comparaciones.`
      );
    } else {
      // Create new household item with this verified store price
      const created = sanitizeHouseholdItem({
        id: 'item-' + Date.now(),
        name: cleanProd,
        category: inStoreChecker.category || 'Despensa',
        stores: [newStoreObj],
        pendingStores: [],
        preferredStore: cleanStore,
        favoriteVariety: inStoreChecker.isFavorite ? cleanVar : '',
        varietyOpinions: cleanVar ? {
          [cleanVar]: {
            opinion: String(inStoreChecker.opinion || '').trim(),
            rating: inStoreChecker.rating || 'liked',
            isFavorite: Boolean(inStoreChecker.isFavorite)
          }
        } : {},
        repurchaseVerdict: buyDecision === 'bought' ? 'yes' : 'maybe',
        notes: ''
      });
      if (created) {
        setHouseholdItems(prev => [...(Array.isArray(prev) ? prev : []), created]);
        showToast(
          'success',
          buyDecision === 'bought' ? '🛒 Producto Creado y Comprado' : '💾 Nuevo Precio Registrado',
          `Se agregó "${cleanProd}" con precio de ${cleanStore} ($${p.toFixed(2)}).`
        );
      }
    }

    setInStoreChecker(null);
  };

  const resetAddForm = () => {
    setItemName('');
    setItemNotes('');
    setProductImage('');
    setStorePrices([
      { storeName: "Costco", variety: '', price: '', quantity: '' },
      { storeName: "Sam's Club", variety: '', price: '', quantity: '' }
    ]);
    setIsAddingItem(false);
  };

  const executeSaveNewItem = (trimmedName, category, validStores, verdict, notes) => {
    const today = getLocalDateString();
    const storesWithDates = (validStores || []).map(s => ({
      ...s,
      updatedAt: s.updatedAt || today
    }));
    const newItem = {
      id: Date.now().toString(),
      name: trimmedName,
      category: category || 'Skincare',
      stores: storesWithDates,
      preferredStore: storesWithDates[0]?.storeName || '',
      repurchaseVerdict: verdict || 'yes',
      notes: notes || ''
    };

    const sanitized = sanitizeHouseholdItem(newItem);
    if (!sanitized) return;

    setHouseholdItems(prev => [...(Array.isArray(prev) ? prev : []), sanitized]);
    resetAddForm();
    setSimilarProductPrompt(null);
    showToast('success', 'Insumo Registrado', `Se guardó "${trimmedName}" en el comparador.`);
  };

  const handleMergeAndCompareWithExisting = (
    targetItem,
    newStores = [],
    newNotes = '',
    asVarietyName = '',
    varietyOpinion = '',
    varietyRating = 'liked',
    isFavorite = false
  ) => {
    if (!targetItem) return;
    const today = getLocalDateString();

    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === targetItem.id) {
        const existingStores = Array.isArray(item.stores) ? item.stores : [];
        const updatedStores = [...existingStores];
        const verifiedStoreNames = new Set();

        newStores.forEach(ns => {
          const varietyVal = String(ns.variety || asVarietyName || '').trim();
          const targetStoreName = String(ns.storeName || '').trim() || 'Tienda';
          const p = safeNumber(ns.price, 0);
          const q = safeNumber(ns.quantity, 1);
          const u = q > 0 ? p / q : 0;
          verifiedStoreNames.add(targetStoreName.toLowerCase());

          const preparedStore = {
            storeName: targetStoreName,
            variety: varietyVal,
            price: p,
            quantity: q,
            unitPrice: u,
            updatedAt: ns.updatedAt || today
          };

          const existingIdx = updatedStores.findIndex(
            s => (s.storeName?.toLowerCase().trim() === targetStoreName.toLowerCase()) &&
                 ((s.variety || '').toLowerCase().trim() === varietyVal.toLowerCase())
          );
          if (existingIdx >= 0) {
            updatedStores[existingIdx] = preparedStore;
          } else {
            updatedStores.push(preparedStore);
          }
        });

        const updatedPending = (Array.isArray(item.pendingStores) ? item.pendingStores : []).filter(
          ps => !verifiedStoreNames.has(ps.storeName?.toLowerCase().trim())
        );

        let preferred = item.preferredStore;
        if (!preferred && updatedStores.length > 0) {
          preferred = updatedStores[0].storeName;
        }

        let combinedNotes = item.notes || '';
        if (newNotes && newNotes.trim() && !combinedNotes.includes(newNotes.trim())) {
          combinedNotes = combinedNotes ? `${combinedNotes} | ${newNotes.trim()}` : newNotes.trim();
        }

        const updatedSubproducts = Array.from(new Set([
          ...(Array.isArray(item.subproducts) ? item.subproducts : []),
          ...updatedStores.map(s => s.variety).filter(Boolean)
        ]));

        const updatedOpinions = { ...(item.varietyOpinions || {}) };
        let updatedFavorite = item.favoriteVariety || '';

        const effectiveVariety = asVarietyName || newStores[0]?.variety || '';
        if (effectiveVariety && (varietyOpinion || varietyRating || isFavorite)) {
          updatedOpinions[effectiveVariety] = {
            opinion: varietyOpinion || updatedOpinions[effectiveVariety]?.opinion || '',
            rating: varietyRating || updatedOpinions[effectiveVariety]?.rating || 'liked',
            isFavorite: Boolean(isFavorite || updatedOpinions[effectiveVariety]?.isFavorite)
          };
          if (isFavorite) {
            updatedFavorite = effectiveVariety;
          }
        }

        return {
          ...item,
          stores: updatedStores,
          pendingStores: updatedPending,
          subproducts: updatedSubproducts,
          preferredStore: preferred,
          notes: combinedNotes,
          varietyOpinions: updatedOpinions,
          favoriteVariety: updatedFavorite
        };
      }
      return item;
    }));

    resetAddForm();
    setSimilarProductPrompt(null);
    const msg = asVarietyName
      ? `Se guardó "${asVarietyName}" dentro de "${targetItem.name}". ¡Evitaste duplicar productos!`
      : `Se añadieron los precios a "${targetItem.name}". ¡Ya puedes comparar entre tiendas!`;
    showToast('success', asVarietyName ? 'Subproducto Registrado' : 'Comparativa Creada', msg);
  };

  const handleToggleFavoriteVariety = (itemId, varietyName) => {
    if (!varietyName) return;
    const cleanVariety = String(varietyName).trim();
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        const isCurrentFav = (item.favoriteVariety || '').toLowerCase().trim() === cleanVariety.toLowerCase();
        const newFav = isCurrentFav ? '' : cleanVariety;
        const currentOpinions = { ...(item.varietyOpinions || {}) };

        // Clear favorite flag on other varieties
        Object.keys(currentOpinions).forEach(k => {
          if (currentOpinions[k]) {
            currentOpinions[k] = { ...currentOpinions[k], isFavorite: false };
          }
        });

        if (newFav) {
          const existing = currentOpinions[newFav] || { opinion: '', rating: 'favorite' };
          currentOpinions[newFav] = {
            ...existing,
            rating: existing.rating === 'disliked' ? 'favorite' : (existing.rating || 'favorite'),
            isFavorite: true
          };
        }

        showToast('success', newFav ? '⭐ Subproducto Favorito' : 'Favorito Removido',
          newFav ? `"${cleanVariety}" marcado como tu favorito en ${item.name}` : `Se quitó la marca de favorito`);

        return {
          ...item,
          favoriteVariety: newFav,
          varietyOpinions: currentOpinions
        };
      }
      return item;
    }));
  };

  const handleSetVarietyRating = (itemId, varietyName, rating) => {
    if (!varietyName) return;
    const cleanVariety = String(varietyName).trim();
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        const currentOpinions = { ...(item.varietyOpinions || {}) };
        const existing = currentOpinions[cleanVariety] || { opinion: '', rating: 'neutral', isFavorite: false };
        const isFav = rating === 'favorite' || existing.isFavorite;

        currentOpinions[cleanVariety] = {
          ...existing,
          rating,
          isFavorite: isFav
        };

        let newFav = item.favoriteVariety;
        if (rating === 'favorite') {
          newFav = cleanVariety;
        }

        const label = rating === 'liked' ? 'Me gustó 👍' : rating === 'disliked' ? 'No me gustó 👎' : rating === 'favorite' ? 'Favorito ⭐' : 'Neutral 😐';
        showToast('info', 'Calificación Actualizada', `"${cleanVariety}": ${label}`);

        return {
          ...item,
          favoriteVariety: newFav,
          varietyOpinions: currentOpinions
        };
      }
      return item;
    }));
  };

  const handleUpdateVarietyOpinion = (itemId, varietyName, opinionText) => {
    if (!varietyName) return;
    const cleanVariety = String(varietyName).trim();
    const cleanText = String(opinionText || '').trim();
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        const currentOpinions = { ...(item.varietyOpinions || {}) };
        const existing = currentOpinions[cleanVariety] || { opinion: '', rating: 'liked', isFavorite: false };
        currentOpinions[cleanVariety] = {
          ...existing,
          opinion: cleanText
        };
        return {
          ...item,
          varietyOpinions: currentOpinions
        };
      }
      return item;
    }));
    if (cleanText) {
      showToast('success', 'Opinión Guardada', `"${cleanText.slice(0, 45)}${cleanText.length > 45 ? '...' : ''}"`);
    }
  };

  const handleOpenAddStore = (item, defaultVariety = '') => {
    setNewStoreName('Costco');
    const chosenVariety = defaultVariety || (selectedVarieties[item.id] !== 'ALL' ? selectedVarieties[item.id] || '' : '');
    setNewStoreVariety(chosenVariety);
    setNewStorePrice('');
    setNewStoreQty('');
    const existingOp = chosenVariety ? item.varietyOpinions?.[chosenVariety] : null;
    setNewStoreRating(existingOp?.rating || 'liked');
    setNewStoreOpinion(existingOp?.opinion || '');
    setNewStoreIsFavorite(chosenVariety ? (item.favoriteVariety === chosenVariety || existingOp?.isFavorite) : false);
    setAddingStoreToItem(item);
  };

  const handleAddItem = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const trimmedName = itemName.trim();
    if (!trimmedName) return;

    // Build stores list (only those with values)
    const validStores = (storePrices || [])
      .filter(s => s && s.storeName && s.price && s.quantity)
      .map(s => {
        const p = safeNumber(s.price, 0);
        const q = safeNumber(s.quantity, 1);
        return {
          storeName: String(s.storeName).trim() || 'Tienda',
          variety: String(s.variety || '').trim(),
          price: p,
          quantity: q,
          unitPrice: q > 0 ? p / q : 0
        };
      })
      .filter(s => s.price > 0 && s.quantity > 0);

    // Scan for duplicate/similar items (checking both main item name, subproducts, and selected category) before adding manually
    const similarMatches = findSimilarHouseholdItems(trimmedName, householdItems, 3, {
      preferredCategory: itemCategory
    });
    if (similarMatches && similarMatches.length > 0) {
      const topMatch = similarMatches[0];
      const suggestedVariety = topMatch.matchType === 'subproduct'
        ? topMatch.matchedSubproduct
        : deriveVarietySuggestion(trimmedName, topMatch.item.name);

      setSimilarProductPrompt({
        matches: similarMatches,
        topMatch,
        similarProduct: topMatch.item,
        newName: trimmedName,
        suggestedVariety,
        newCategory: itemCategory || 'Skincare',
        validStores,
        newNotes: itemNotes || '',
        newVerdict: itemVerdict || 'yes'
      });
      return;
    }

    executeSaveNewItem(trimmedName, itemCategory, validStores, itemVerdict, itemNotes);
  };

  const handleDeleteItem = (id, name) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar "${name || 'este producto'}" del comparador de precios?`)) {
      return;
    }
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).filter(i => i && i.id !== id));
    showToast('warning', 'Insumo Eliminado', `Se eliminó "${name}"`);
  };

  // Open item editor modal
  const handleOpenEdit = (item) => {
    const currentStores = Array.isArray(item.stores) ? item.stores : [];
    setEditingItem({
      id: item.id,
      name: item.name || '',
      category: item.category || 'Higiene',
      repurchaseVerdict: item.repurchaseVerdict || 'yes',
      preferredStore: item.preferredStore || '',
      favoriteVariety: item.favoriteVariety || '',
      varietyOpinions: { ...(item.varietyOpinions || {}) },
      pendingStores: Array.isArray(item.pendingStores) ? [...item.pendingStores] : [],
      notes: item.notes || '',
      stores: currentStores.length > 0
        ? currentStores.map(s => ({
            storeName: s.storeName || '',
            variety: s.variety || '',
            price: s.price !== undefined && s.price !== null ? s.price : '',
            quantity: s.quantity !== undefined && s.quantity !== null ? s.quantity : '',
            unitPrice: s.unitPrice || 0,
            updatedAt: s.updatedAt || getLocalDateString()
          }))
        : [{ storeName: 'Costco', variety: '', price: '', quantity: '', updatedAt: getLocalDateString() }]
    });
  };

  // Save edited item
  const handleSaveEdit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!editingItem || !editingItem.name?.trim()) {
      showToast('warning', 'Campo Requerido', 'El nombre del insumo no puede estar vacío.');
      return;
    }

    const trimmedName = editingItem.name.trim();
    const today = getLocalDateString();

    // Validate stores list
    const validStores = (editingItem.stores || [])
      .filter(s => s && String(s.storeName || '').trim() && s.price !== '' && s.quantity !== '')
      .map(s => {
        const p = safeNumber(s.price, 0);
        const q = safeNumber(s.quantity, 1);
        return {
          storeName: String(s.storeName).trim() || 'Tienda',
          variety: String(s.variety || '').trim(),
          price: p,
          quantity: q,
          unitPrice: q > 0 ? p / q : 0,
          updatedAt: s.updatedAt || today
        };
      })
      .filter(s => s.price > 0 && s.quantity > 0);

    let prefStore = editingItem.preferredStore;
    if (prefStore && !validStores.some(s => s.storeName === prefStore)) {
      prefStore = validStores[0]?.storeName || '';
    } else if (!prefStore && validStores.length > 0) {
      prefStore = validStores[0]?.storeName || '';
    }

    const updatedObj = {
      id: editingItem.id,
      name: trimmedName,
      category: editingItem.category || 'Higiene',
      stores: validStores,
      pendingStores: editingItem.pendingStores || [],
      preferredStore: prefStore,
      favoriteVariety: editingItem.favoriteVariety || '',
      varietyOpinions: editingItem.varietyOpinions || {},
      repurchaseVerdict: editingItem.repurchaseVerdict || 'yes',
      notes: editingItem.notes || ''
    };

    const sanitized = sanitizeHouseholdItem(updatedObj);
    if (!sanitized) return;

    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(i => (i && i.id === sanitized.id ? sanitized : i)));
    showToast('success', 'Insumo Actualizado', `Se guardaron los cambios para "${trimmedName}".`);
    setEditingItem(null);
  };

  const handleSetPreferred = (itemId, storeName) => {
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        showToast('success', 'Preferencia Guardada', `Tienda preferida para ${item.name}: ${storeName}`);
        return { ...item, preferredStore: storeName };
      }
      return item;
    }));
  };

  const handleSetVerdict = (itemId, newVerdict) => {
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        return { ...item, repurchaseVerdict: newVerdict };
      }
      return item;
    }));
    let label = 'Marcado como: Ya tengo (En uso) 🏠';
    if (newVerdict === 'running_low') label = 'Marcado como: Ya casi se necesita ⚠️';
    else if (newVerdict === 'need_to_buy') label = 'Marcado como: Necesito Comprar 🛒';
    else if (newVerdict === 'buy_later') label = 'Marcado como: Sí volvería a comprar (Más adelante / Temporada) 🔄';
    else if (newVerdict === 'maybe') label = 'Marcado como: Por Probar / En la mira ✨';
    else if (newVerdict === 'no') label = 'Marcado como: No volver a comprar ✕';
    showToast('info', 'Estado Actualizado', label);
  };

  const handleAddStorePrice = (e, buyDecision = 'save_only') => {
    if (e && e.preventDefault) e.preventDefault();
    if (!newStorePrice || !newStoreQty || !addingStoreToItem) return;

    const trimmedStore = String(newStoreName || '').trim() || 'Tienda';
    const trimmedVariety = String(newStoreVariety || '').trim();
    const p = safeNumber(newStorePrice, 0);
    const q = safeNumber(newStoreQty, 1);
    if (p <= 0 || q <= 0) return;

    const today = getLocalDateString();
    const newStoreObj = {
      storeName: trimmedStore,
      variety: trimmedVariety,
      price: p,
      quantity: q,
      unitPrice: p / q,
      updatedAt: today
    };

    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === addingStoreToItem.id) {
        const currentStores = (Array.isArray(item.stores) ? item.stores : []).filter(s => s && typeof s === 'object');
        // If same store AND variety already exists, overwrite it. Else add it.
        const filteredStores = currentStores.filter(
          s => !(s.storeName?.toLowerCase().trim() === trimmedStore.toLowerCase() &&
                 (s.variety || '').toLowerCase().trim() === trimmedVariety.toLowerCase())
        );
        const updatedStores = [...filteredStores, newStoreObj];
        const updatedSubproducts = Array.from(new Set([
          ...(Array.isArray(item.subproducts) ? item.subproducts : []),
          ...updatedStores.map(s => s.variety).filter(Boolean)
        ]));

        // Remove this store from pendingStores now that its price is verified
        const updatedPending = (Array.isArray(item.pendingStores) ? item.pendingStores : []).filter(
          ps => ps.storeName?.toLowerCase().trim() !== trimmedStore.toLowerCase()
        );

        const updatedOpinions = { ...(item.varietyOpinions || {}) };
        let updatedFavorite = item.favoriteVariety || '';

        if (trimmedVariety && (newStoreOpinion || newStoreRating || newStoreIsFavorite)) {
          updatedOpinions[trimmedVariety] = {
            opinion: newStoreOpinion.trim(),
            rating: newStoreRating || 'liked',
            isFavorite: Boolean(newStoreIsFavorite)
          };
          if (newStoreIsFavorite) {
            updatedFavorite = trimmedVariety;
          }
        }

        return {
          ...item,
          stores: updatedStores,
          pendingStores: updatedPending,
          subproducts: updatedSubproducts,
          preferredStore: item.preferredStore || trimmedStore,
          repurchaseVerdict: buyDecision === 'bought' ? 'yes' : item.repurchaseVerdict,
          varietyOpinions: updatedOpinions,
          favoriteVariety: updatedFavorite
        };
      }
      return item;
    }));

    showToast(
      'success',
      buyDecision === 'bought' ? '🛒 ¡Comprado y Precio Guardado!' : 'Precio Agregado',
      buyDecision === 'bought'
        ? `Se registró el costo en ${trimmedStore} y se marcó "${addingStoreToItem.name}" como comprado.`
        : `Se añadió costo para ${trimmedStore}${trimmedVariety ? ` (${trimmedVariety})` : ''}`
    );
    setNewStorePrice('');
    setNewStoreQty('');
    setNewStoreVariety('');
    setNewStoreRating('liked');
    setNewStoreOpinion('');
    setNewStoreIsFavorite(false);
    setAddingStoreToItem(null);
  };

  const removeStoreFromItem = (itemId, storeName, variety = '') => {
    const label = variety ? `${storeName} (${variety})` : storeName;
    if (!window.confirm(`¿Estás seguro de que deseas eliminar "${label}" de este producto?`)) {
      return;
    }
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        const currentStores = (Array.isArray(item.stores) ? item.stores : []).filter(s => s && typeof s === 'object');
        const updatedStores = currentStores.filter(
          s => !(s.storeName === storeName && (s.variety || '') === (variety || ''))
        );
        let newPref = item.preferredStore;
        if (newPref === storeName && !updatedStores.some(s => s.storeName === storeName)) {
          newPref = updatedStores[0]?.storeName || '';
        }
        const updatedSubproducts = Array.from(new Set(updatedStores.map(s => s.variety).filter(Boolean)));
        return {
          ...item,
          stores: updatedStores,
          subproducts: updatedSubproducts,
          preferredStore: newPref
        };
      }
      return item;
    }));
    showToast('info', 'Precio Removido', `Se quitó ${label}`);
  };

  const handleUpdateNotes = (itemId, notes) => {
    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === itemId) {
        return { ...item, notes: String(notes || '') };
      }
      return item;
    }));
  };

  // Safe normalized list & Filter
  const safeItemsList = sanitizeHouseholdList(householdItems);
  const needToBuyCount = safeItemsList.filter(i => i && i.repurchaseVerdict === 'need_to_buy').length;
  const runningLowCount = safeItemsList.filter(i => i && i.repurchaseVerdict === 'running_low').length;
  const buyLaterCount = safeItemsList.filter(i => i && i.repurchaseVerdict === 'buy_later').length;
  const noBuyHouseholdCount = safeItemsList.filter(i => i && i.repurchaseVerdict === 'no').length;

  // Unified "NO COMPRAR" catalog combining:
  // 1) Household / Comparator items marked as repurchaseVerdict === 'no'
  // 2) Specific varieties/brands rated as 'disliked' ("No me gustó") inside otherwise active products
  // 3) Daily routine products marked as status === 'never'
  // 4) Pet routine products marked as status === 'never'
  const doNotBuyEntries = (() => {
    const entries = [];
    const seenKeys = new Set();

    // 1. Household items marked as 'no' (No volver a comprar)
    safeItemsList.forEach(item => {
      if (!item) return;
      if (item.repurchaseVerdict === 'no') {
        const key = `prod::${normalizeString(item.name)}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          const itemStores = Array.from(new Set((item.stores || []).map(s => s.storeName).filter(Boolean)));
          entries.push({
            id: `dnb-h-${item.id}`,
            householdItemId: item.id,
            name: item.name,
            variety: '',
            category: item.category || 'Alacena',
            reason: item.notes || '',
            stores: itemStores,
            sourceType: 'household',
            sourceLabel: 'Alacena / Comparador'
          });
        }
      }

      // 2. Specific disliked brands/varieties inside an item
      const opinions = item.varietyOpinions && typeof item.varietyOpinions === 'object' ? item.varietyOpinions : {};
      Object.entries(opinions).forEach(([varName, opObj]) => {
        if (!varName || !opObj || opObj.rating !== 'disliked') return;
        const key = `var::${normalizeString(item.name)}::${normalizeString(varName)}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        const varStores = Array.from(new Set(
          (item.stores || [])
            .filter(s => (s.variety || '').toLowerCase().trim() === varName.toLowerCase().trim())
            .map(s => s.storeName)
            .filter(Boolean)
        ));
        entries.push({
          id: `dnb-var-${item.id}-${varName}`,
          householdItemId: item.id,
          name: item.name,
          variety: varName,
          category: item.category || 'Alacena',
          reason: opObj.opinion || 'Variedad / marca marcada como "No me gustó"',
          stores: varStores,
          sourceType: 'variety',
          sourceLabel: 'Marca / Variedad descartada'
        });
      });
    });

    // 3. Daily routine products marked as 'never' (🚫 No volver a usar)
    (Array.isArray(schedule) ? schedule : []).forEach(step => {
      if (!step || !Array.isArray(step.products)) return;
      step.products.forEach(prod => {
        if (!prod || prod.status !== 'never' || !prod.name) return;
        const key = `prod::${normalizeString(prod.name)}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        entries.push({
          id: `dnb-sched-${step.id}-${prod.id || prod.name}`,
          householdItemId: null,
          name: prod.name,
          variety: '',
          category: 'Rutina Diaria',
          reason: `Marcado como "No volver a usar" en tu rutina (${step.title || 'Rutina Diaria'}).`,
          stores: [],
          sourceType: 'schedule',
          sourceLabel: 'Rutina Diaria'
        });
      });
    });

    // 4. Pet care routine products marked as 'never'
    const petRoutine = Array.isArray(petData?.dailyRoutine) ? petData.dailyRoutine : [];
    petRoutine.forEach(step => {
      if (!step || !Array.isArray(step.products)) return;
      step.products.forEach(prod => {
        if (!prod || prod.status !== 'never' || !prod.name) return;
        const key = `prod::${normalizeString(prod.name)}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        entries.push({
          id: `dnb-pet-${step.id}-${prod.id || prod.name}`,
          householdItemId: null,
          name: prod.name,
          variety: '',
          category: 'Mascota',
          reason: `Marcado como "No volver a usar" en rutina de ${petData?.profile?.name || 'Mona'} (${step.title || 'Cuidado'}).`,
          stores: [],
          sourceType: 'pet',
          sourceLabel: `Mascota (${petData?.profile?.name || 'Mona'})`
        });
      });
    });

    return entries;
  })();

  // Detect if a typed product name (and optional variety) matches a "NO COMPRAR" entry
  const findMatchingDoNotBuy = (queryName = '', queryVariety = '') => {
    const cleanQ = normalizeString(queryName);
    const cleanVar = normalizeString(queryVariety);
    if (cleanQ.length < 2 && cleanVar.length < 2) return [];

    return doNotBuyEntries.filter(entry => {
      const eName = normalizeString(entry.name);
      const eVar = normalizeString(entry.variety);
      if (entry.sourceType === 'variety') {
        const nameMatch = cleanQ.length >= 2 && (eName.includes(cleanQ) || cleanQ.includes(eName));
        const varMatch = (cleanVar.length >= 2 && eVar && (eVar.includes(cleanVar) || cleanVar.includes(eVar)))
          || (cleanQ.length >= 3 && eVar && (cleanQ.includes(eVar) || eVar.includes(cleanQ)));
        return varMatch || (nameMatch && !cleanVar);
      }
      if (cleanQ.length >= 2 && (eName.includes(cleanQ) || cleanQ.includes(eName))) return true;
      if (cleanVar.length >= 3 && (eName.includes(cleanVar) || cleanVar.includes(eName))) return true;
      return false;
    });
  };

  // Shopping list helper: quick add item to "Necesito Comprar"
  const handleQuickAddToShoppingList = (e) => {
    e.preventDefault();
    const cleanName = quickBuyName.trim();
    if (!cleanName) return;

    const existing = safeItemsList.find(
      it => normalizeString(it.name) === normalizeString(cleanName)
    );

    if (existing) {
      if (existing.repurchaseVerdict === 'no') {
        const proceed = window.confirm(
          `⚠️ ¡ALTO! "${existing.name}" está marcado como NO VOLVER A COMPRAR${existing.notes ? ` (${existing.notes})` : ''}.\n\n¿Seguro que deseas cambiarlo a "Necesito Comprar"?`
        );
        if (!proceed) return;
      }
      setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(it => {
        if (it && it.id === existing.id) {
          return {
            ...it,
            repurchaseVerdict: 'need_to_buy',
            preferredStore: quickBuyStore.trim() || it.preferredStore
          };
        }
        return it;
      }));
      showToast('success', '🛒 Agregado a Lista de Súper', `"${existing.name}" ahora está en "Necesito Comprar".`);
    } else {
      const doNotBuyHits = findMatchingDoNotBuy(cleanName);
      if (doNotBuyHits.length > 0) {
        const hitSummary = doNotBuyHits.map(h => h.variety ? `${h.name} (${h.variety})` : h.name).join(', ');
        const proceed = window.confirm(
          `⚠️ ¡CUIDADO! Detectamos coincidencia en tu lista de NO COMPRAR: ${hitSummary}.\n\n¿Seguro que deseas agregar "${cleanName}" a tu lista de compras?`
        );
        if (!proceed) return;
      }
      const newItem = sanitizeHouseholdItem({
        id: 'h-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        name: cleanName,
        category: quickBuyCategory || 'Alimentos',
        stores: [],
        preferredStore: quickBuyStore.trim() || '',
        repurchaseVerdict: 'need_to_buy',
        notes: ''
      });
      if (newItem) {
        setHouseholdItems(prev => [newItem, ...(Array.isArray(prev) ? prev : [])]);
        showToast('success', '🛒 Producto Agregado al Súper', `"${cleanName}" se añadió a tu lista de compras.`);
      }
    }

    setQuickBuyName('');
    setQuickBuyStore('');
  };

  // Shopping list helper: quick add directly to "NO COMPRAR"
  const handleQuickAddToDoNotBuy = (e) => {
    e.preventDefault();
    const cleanName = quickDoNotBuyName.trim();
    const cleanReason = quickDoNotBuyReason.trim();
    if (!cleanName) return;

    const existing = safeItemsList.find(
      it => normalizeString(it.name) === normalizeString(cleanName)
    );

    if (existing) {
      setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(it => {
        if (it && it.id === existing.id) {
          return {
            ...it,
            repurchaseVerdict: 'no',
            notes: cleanReason
              ? (it.notes && !it.notes.includes(cleanReason) ? `${it.notes} • ${cleanReason}` : cleanReason)
              : it.notes
          };
        }
        return it;
      }));
      showToast('warning', '🚫 Marcado como NO Comprar', `"${existing.name}" ahora aparecerá en tus alertas anti-error al hacer el súper.`);
    } else {
      const newItem = sanitizeHouseholdItem({
        id: 'h-dnb-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
        name: cleanName,
        category: 'Alimentos',
        stores: [],
        preferredStore: '',
        repurchaseVerdict: 'no',
        notes: cleanReason || 'Marcado para no volver a comprar por error.'
      });
      if (newItem) {
        setHouseholdItems(prev => [newItem, ...(Array.isArray(prev) ? prev : [])]);
        showToast('warning', '🚫 Agregado a NO Comprar', `"${cleanName}" quedó registrado para evitar comprarlo de nuevo.`);
      }
    }

    setQuickDoNotBuyName('');
    setQuickDoNotBuyReason('');
  };

  // Mark checked shopping list items as bought (in stock / 'yes')
  const handleFinishCheckedShoppingItems = () => {
    const checkedIds = Object.keys(shoppingCheckedIds).filter(id => shoppingCheckedIds[id]);
    if (checkedIds.length === 0) return;

    setHouseholdItems(prev => (Array.isArray(prev) ? prev : []).map(it => {
      if (it && checkedIds.includes(it.id)) {
        return { ...it, repurchaseVerdict: 'yes' };
      }
      return it;
    }));
    setShoppingCheckedIds({});
    showToast('success', '✅ ¡Súper Actualizado!', `${checkedIds.length} ${checkedIds.length === 1 ? 'producto marcado' : 'productos marcados'} como "Ya lo tengo / Comprado".`);
  };

  // Copy formatted Supermarket List (including 🚫 NO COMPRAR reminder!) to clipboard
  const handleCopyShoppingList = (itemsToBuy = [], dnbList = []) => {
    const storeHeading = shoppingStoreFilter !== 'All' ? ` (${shoppingStoreFilter})` : '';
    const lines = [];
    lines.push(`🛒 LISTA DE SÚPER${storeHeading}`);
    lines.push(`📅 ${formatDisplayDate(getLocalDateString())}`);
    lines.push('');

    const urgentItems = itemsToBuy.filter(i => i.repurchaseVerdict === 'need_to_buy');
    const lowItems = itemsToBuy.filter(i => i.repurchaseVerdict === 'running_low');
    const wishItems = itemsToBuy.filter(i => i.repurchaseVerdict === 'maybe');

    const formatBuyLine = (it) => {
      const cheapest = getCheapestStore(it.stores);
      const storeHint = it.preferredStore || cheapest?.storeName || '';
      const favHint = it.favoriteVariety ? ` [${it.favoriteVariety}]` : '';
      const priceHint = cheapest ? ` (~$${cheapest.priceNum.toFixed(0)} en ${cheapest.storeName})` : (storeHint ? ` (${storeHint})` : '');
      const checkMark = shoppingCheckedIds[it.id] ? '✅' : '⬜';
      return `${checkMark} ${it.name}${favHint}${priceHint}`;
    };

    if (urgentItems.length > 0) {
      lines.push('🔴 NECESITO COMPRAR:');
      urgentItems.forEach(it => lines.push(formatBuyLine(it)));
      lines.push('');
    }
    if (lowItems.length > 0) {
      lines.push('🟠 YA CASI SE ACABA:');
      lowItems.forEach(it => lines.push(formatBuyLine(it)));
      lines.push('');
    }
    if (wishItems.length > 0) {
      lines.push('✨ POR PROBAR:');
      wishItems.forEach(it => lines.push(formatBuyLine(it)));
      lines.push('');
    }
    if (itemsToBuy.length === 0) {
      lines.push('• (Sin productos pendientes por comprar en este filtro)');
      lines.push('');
    }

    if (includeDoNotBuyInCopy && dnbList.length > 0) {
      lines.push('━━━━━━━━━━━━━━━━━━━━');
      lines.push('🚫 NO COMPRAR (EVITAR POR ERROR):');
      dnbList.forEach(entry => {
        const label = entry.variety ? `${entry.name} — Marca/Var: ${entry.variety}` : entry.name;
        const why = entry.reason ? ` (${entry.reason})` : '';
        lines.push(`❌ ${label}${why}`);
      });
    }

    const fullText = lines.join('\n').trim();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(fullText)
        .then(() => {
          showToast(
            'success',
            '📋 Lista de Súper Copiada',
            includeDoNotBuyInCopy && dnbList.length > 0
              ? `Copiada con ${itemsToBuy.length} por comprar y ${dnbList.length} en "🚫 NO COMPRAR".`
              : `Copiada con ${itemsToBuy.length} productos por comprar.`
          );
        })
        .catch(() => {
          window.prompt('Copia tu Lista de Súper:', fullText);
        });
    } else {
      window.prompt('Copia tu Lista de Súper:', fullText);
    }
  };

  const filteredItems = safeItemsList
    .filter(item => {
      if (!item) return false;
      const matchesSearch = !searchTerm.trim() || scoreHouseholdItemSearch(searchTerm, item) > 0;
      
      let matchesCategory = true;
      if (categoryFilter === 'need_to_buy') {
        matchesCategory = item.repurchaseVerdict === 'need_to_buy';
      } else if (categoryFilter === 'running_low') {
        matchesCategory = item.repurchaseVerdict === 'running_low';
      } else if (categoryFilter === 'to_buy_all') {
        matchesCategory = item.repurchaseVerdict === 'need_to_buy' || item.repurchaseVerdict === 'running_low';
      } else if (categoryFilter === 'in_stock') {
        matchesCategory = item.repurchaseVerdict === 'yes';
      } else if (categoryFilter === 'buy_later') {
        matchesCategory = item.repurchaseVerdict === 'buy_later';
      } else if (categoryFilter === 'wishlist') {
        matchesCategory = item.repurchaseVerdict === 'maybe';
      } else if (categoryFilter === 'no_buy') {
        matchesCategory = item.repurchaseVerdict === 'no';
      } else if (categoryFilter !== 'All') {
        matchesCategory = item.category === categoryFilter;
      }
      return matchesSearch && matchesCategory;
    })
    .sort((a, b) => {
      if (!searchTerm.trim()) return 0;
      return scoreHouseholdItemSearch(searchTerm, b) - scoreHouseholdItemSearch(searchTerm, a);
    });

  // Calculate cheapest store helper
  const getCheapestStore = (stores) => {
    if (!Array.isArray(stores) || stores.length === 0) return null;
    const valid = stores
      .filter(s => s && typeof s === 'object')
      .map(s => {
        const p = safeNumber(s.price, 0);
        const q = safeNumber(s.quantity, 1);
        const u = typeof s.unitPrice === 'number' && !isNaN(s.unitPrice)
          ? s.unitPrice
          : (q > 0 ? p / q : 0);
        return {
          ...s,
          priceNum: p,
          qtyNum: q,
          unitPriceNum: u
        };
      })
      .filter(s => s.priceNum > 0 && s.qtyNum > 0 && s.unitPriceNum > 0);

    if (valid.length === 0) return null;
    return valid.reduce((prev, curr) => (prev.unitPriceNum < curr.unitPriceNum ? prev : curr));
  };

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* Shared Stores Datalist for Autocomplete */}
      <datalist id="stores-preset-list">
        {storesPreset.map(st => (
          <option key={st} value={st} />
        ))}
      </datalist>

      {/* Search, Filter & Add Row */}
      <div className="flex flex-col gap-3 bg-[#171a24] p-4 rounded-xl border border-[#e0a96d]/15">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-col sm:flex-row gap-3 flex-1 items-stretch sm:items-center">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
              <input
                type="text"
                placeholder="Buscar insumo, marca o nota..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2.5 pl-10 pr-4 text-slate-100 text-sm focus:outline-none focus:border-[#e0a96d] transition-colors"
              />
            </div>
            
            {/* Category Filter */}
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-300 text-sm focus:outline-none focus:border-[#e0a96d] cursor-pointer"
            >
              <option value="All">Todas las categorías y estados</option>
              <optgroup label="Filtrar por Estado">
                <option value="need_to_buy" className="text-amber-400 font-bold">🛒 Necesito Comprar ({needToBuyCount})</option>
                <option value="running_low" className="text-orange-400 font-bold">⚠️ Ya casi se necesita ({runningLowCount})</option>
                <option value="to_buy_all" className="text-amber-300 font-bold">🛍️ Por Comprar + Ya casi ({needToBuyCount + runningLowCount})</option>
                <option value="in_stock" className="text-emerald-400 font-bold">🏠 Ya tengo / En uso</option>
                <option value="buy_later" className="text-cyan-300 font-bold">🔄 Sí volvería a comprar / Más adelante ({buyLaterCount})</option>
                <option value="wishlist" className="text-purple-300 font-bold">✨ Por probar / En la mira</option>
                <option value="no_buy" className="text-rose-400 font-bold">✕ No volver a comprar ({noBuyHouseholdCount})</option>
              </optgroup>
              <optgroup label="Categorías de Insumos">
                {categories.filter(c => c !== 'All').map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </optgroup>
            </select>

            {/* Quick Filter Pills */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setCategoryFilter(prev => prev === 'need_to_buy' ? 'All' : 'need_to_buy')}
                className={`py-2 px-3 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                  categoryFilter === 'need_to_buy'
                    ? 'bg-amber-500 text-[#0b0c10] border-amber-400 shadow-lg shadow-amber-500/20'
                    : 'bg-[#0b0c10] hover:bg-[#0b0c10]/80 text-amber-300 border-amber-500/30'
                }`}
                title="Filtrar productos que necesitas comprar"
              >
                <ShoppingCart className="w-3.5 h-3.5" />
                <span>Por Comprar ({needToBuyCount})</span>
              </button>

              {runningLowCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter(prev => prev === 'running_low' ? 'All' : 'running_low')}
                  className={`py-2 px-2.5 sm:px-3 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                    categoryFilter === 'running_low'
                      ? 'bg-orange-500 text-[#0b0c10] border-orange-400 shadow-lg shadow-orange-500/20'
                      : 'bg-[#0b0c10] hover:bg-[#0b0c10]/80 text-orange-300 border-orange-500/30'
                  }`}
                  title="Filtrar productos que ya casi se terminan"
                >
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>Ya casi ({runningLowCount})</span>
                </button>
              )}

              {noBuyHouseholdCount > 0 && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter(prev => prev === 'no_buy' ? 'All' : 'no_buy')}
                  className={`py-2 px-2.5 sm:px-3 rounded-lg text-xs font-bold border transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 ${
                    categoryFilter === 'no_buy'
                      ? 'bg-rose-500 text-white border-rose-400 shadow-lg shadow-rose-500/20'
                      : 'bg-[#0b0c10] hover:bg-rose-500/10 text-rose-300 border-rose-500/30'
                  }`}
                  title="Ver productos marcados como No volver a comprar"
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>No comprar ({noBuyHouseholdCount})</span>
                </button>
              )}
            </div>
          </div>

          <button
            onClick={() => {
              setIsAddingItem(!isAddingItem);
              if (!isAddingItem) {
                setIsExploringStores(false);
                setIsStoreVisitOpen(false);
                setIsShoppingListOpen(false);
                setIsMissingInStoreOpen(false);
              }
            }}
            className="btn-rose-gold text-xs font-bold py-2.5 px-5 rounded-lg flex items-center gap-2 cursor-pointer transition-all self-stretch lg:self-auto justify-center shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar Insumo</span>
          </button>
        </div>

        {/* Smart Shopping & Verification Action Bar */}
        {(() => {
          const totalPendingChecks = safeItemsList.reduce(
            (sum, it) => sum + (Array.isArray(it.pendingStores) ? it.pendingStores.length : 0),
            0
          );
          const totalSuperBuyCount = needToBuyCount + runningLowCount;
          return (
            <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {/* 0. Button: Lista de Súper (con sección integrada de 🚫 Productos a NO Comprar) */}
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !isShoppingListOpen;
                    setIsShoppingListOpen(nextOpen);
                    if (nextOpen) {
                      setIsExploringStores(false);
                      setIsStoreVisitOpen(false);
                      setIsReceiptScannerOpen(false);
                      setIsMissingInStoreOpen(false);
                      setIsAddingItem(false);
                    }
                  }}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                    isShoppingListOpen
                      ? 'bg-[#e0a96d] text-[#0b0c10] border-[#e0a96d] shadow-lg shadow-[#e0a96d]/25'
                      : 'bg-gradient-to-r from-amber-500/15 to-rose-500/15 hover:from-amber-500/25 hover:to-rose-500/25 text-[#f5d4af] border-[#e0a96d]/45'
                  }`}
                >
                  <ClipboardList className="w-4 h-4" />
                  <span>🛒 Lista de Súper</span>
                  <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                    isShoppingListOpen ? 'bg-[#0b0c10] text-[#e0a96d]' : 'bg-amber-500/20 text-amber-300 border border-amber-500/35'
                  }`}>
                    {totalSuperBuyCount} comprar
                  </span>
                  {doNotBuyEntries.length > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      isShoppingListOpen ? 'bg-rose-950 text-rose-200' : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                    }`}>
                      🚫 {doNotBuyEntries.length} evitar
                    </span>
                  )}
                </button>

                {/* 0.5. Button: Lista muy sencilla y corta de productos registrados que NO tienen precio en una tienda */}
                <button
                  type="button"
                  onClick={() => {
                    const nextOpen = !isMissingInStoreOpen;
                    setIsMissingInStoreOpen(nextOpen);
                    if (nextOpen) {
                      setIsShoppingListOpen(false);
                      setIsExploringStores(false);
                      setIsStoreVisitOpen(false);
                      setIsReceiptScannerOpen(false);
                      setIsMissingInStoreOpen(false);
                      setIsAddingItem(false);
                    }
                  }}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                    isMissingInStoreOpen
                      ? 'bg-indigo-500 text-white border-indigo-400 shadow-lg shadow-indigo-500/25'
                      : 'bg-indigo-500/15 hover:bg-indigo-500/25 text-indigo-200 border-indigo-500/40'
                  }`}
                  title="Lista sencilla y corta: elige una tienda y ve qué productos ya registrados te faltan por cotizar ahí"
                >
                  <Search className="w-4 h-4" />
                  <span>🔍 Sin Precio en Tienda (Lista Corta)</span>
                </button>

                {/* 1. Button: Buscar sugerencias o tiendas donde vendan un producto o equivalente */}
                <button
                  type="button"
                  onClick={() => {
                    if (isExploringStores) {
                      setIsExploringStores(false);
                    } else {
                      setIsShoppingListOpen(false);
                      setIsMissingInStoreOpen(false);
                      handleOpenStoreExplorer(null);
                    }
                  }}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer ${
                    isExploringStores
                      ? 'bg-[#e0a96d] text-[#0b0c10] border-[#e0a96d] shadow-lg shadow-[#e0a96d]/20'
                      : 'bg-[#0b0c10] hover:bg-slate-900 text-[#e0a96d] border-[#e0a96d]/35'
                  }`}
                >
                  <Compass className="w-4 h-4" />
                  <span>🧭 ¿Dónde lo venden? / Buscar Equivalentes</span>
                </button>

                {/* 2. Button: Elegir una tienda y ver la lista de productos que debo buscar */}
                <button
                  type="button"
                  onClick={() => {
                    setIsStoreVisitOpen(!isStoreVisitOpen);
                    if (!isStoreVisitOpen) {
                      setIsExploringStores(false);
                      setIsAddingItem(false);
                      setIsShoppingListOpen(false);
                      setIsMissingInStoreOpen(false);
                    }
                  }}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer ${
                    isStoreVisitOpen
                      ? 'bg-emerald-500 text-[#0b0c10] border-emerald-400 shadow-lg shadow-emerald-500/20'
                      : 'bg-[#0b0c10] hover:bg-slate-900 text-emerald-300 border-emerald-500/35'
                  }`}
                >
                  <Store className="w-4 h-4" />
                  <span>🏪 Elegir Tienda (Lista por Buscar)</span>
                  {totalPendingChecks > 0 && (
                    <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                      isStoreVisitOpen ? 'bg-[#0b0c10] text-emerald-300' : 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    }`}>
                      {totalPendingChecks} por verificar
                    </span>
                  )}
                </button>

                {/* 3. Button: Estoy en la tienda y veo el precio -> Cotizar y comparar con mis registros */}
                <button
                  type="button"
                  onClick={() => handleOpenInStoreChecker({ storeName: isStoreVisitOpen ? selectedVisitStore : 'Costco' })}
                  className="py-2 px-3.5 rounded-xl text-xs font-bold border bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border-amber-500/40 transition-all flex items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Scale className="w-4 h-4 text-amber-400" />
                  <span>🏷️ Estoy en la Tienda: Vi un Precio (Comparar y Decidir)</span>
                </button>

                {/* 4. Button: Foto de Precio / Anaquel (1 clic -> lee precio y pregunta tienda si no se ve) */}
                <input
                  type="file"
                  ref={priceTagFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handlePriceTagPhotoUpload}
                />
                <button
                  type="button"
                  onClick={() => priceTagFileInputRef.current?.click()}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                    isReceiptScannerOpen && receiptScanMode === 'price_tag'
                      ? 'bg-emerald-500 text-[#0b0c10] border-emerald-400 shadow-lg shadow-emerald-500/20'
                      : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border-emerald-500/40'
                  }`}
                >
                  <Camera className="w-4 h-4" />
                  <span>📷 Foto de Precio (Anaquel)</span>
                </button>

                {/* 5. Button: Escanear Ticket de Compra (Foto) -> Detectar productos nuevos o cambios de precio */}
                <input
                  type="file"
                  ref={receiptFileInputRef}
                  accept="image/*"
                  className="hidden"
                  onChange={handleReceiptPhotoUpload}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (isReceiptScannerOpen && receiptScanMode === 'receipt') {
                      setIsReceiptScannerOpen(false);
                    } else {
                      setReceiptScanMode('receipt');
                      setIsReceiptScannerOpen(true);
                      setIsExploringStores(false);
                      setIsStoreVisitOpen(false);
                      setIsShoppingListOpen(false);
                      setIsMissingInStoreOpen(false);
                      setIsAddingItem(false);
                    }
                  }}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold border transition-all flex items-center gap-2 cursor-pointer shadow-sm ${
                    isReceiptScannerOpen && receiptScanMode === 'receipt'
                      ? 'bg-sky-500 text-[#0b0c10] border-sky-400 shadow-lg shadow-sky-500/20'
                      : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border-sky-500/40'
                  }`}
                >
                  <Receipt className="w-4 h-4" />
                  <span>🧾 Escanear Ticket (Foto)</span>
                </button>
              </div>

              <span className="text-[10px] text-slate-400 hidden xl:inline">
                Compara en tiempo real contra los precios y fechas que tú ya registraste
              </span>
            </div>
          );
        })()}

        {/* Main Search Bar Product Suggestions when typing (e.g. "mas", "más", "papel", "jamon") */}
        {searchTerm.trim().length >= 2 && (() => {
          const matchingRegistered = safeItemsList
            .map(it => ({ item: it, score: scoreHouseholdItemSearch(searchTerm.trim(), it) }))
            .filter(entry => entry.score >= 280)
            .sort((a, b) => b.score - a.score)
            .slice(0, 5)
            .map(entry => entry.item);

          const registeredNormNames = new Set(matchingRegistered.map(it => normalizeString(it.name)));
          const mainPossible = (suggestPossibleProducts(
            searchTerm.trim(),
            categories.includes(categoryFilter) ? categoryFilter : 'All'
          ) || []).filter(p => !registeredNormNames.has(normalizeString(p.name)));

          if (matchingRegistered.length === 0 && mainPossible.length === 0) return null;

          return (
            <div className="pt-2.5 border-t border-slate-800/80 space-y-2">
              {matchingRegistered.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>✓ En tus productos registrados:</span>
                  </span>
                  {matchingRegistered.map(regItem => (
                    <button
                      key={regItem.id}
                      type="button"
                      onClick={() => handleOpenStoreExplorer(regItem)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-200 hover:text-[#0b0c10] border border-emerald-500/40 text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5"
                      title="Ver tiendas sugeridas y tus precios para este producto"
                    >
                      <span>{regItem.name}</span>
                      <span className="text-[9.5px] opacity-80">({regItem.category})</span>
                    </button>
                  ))}
                </div>
              )}

              {mainPossible.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[11px] font-bold text-[#e0a96d] flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>💡 ¿Buscas "{searchTerm.trim()}"? Otros productos posibles para verificar tiendas:</span>
                  </span>
                  {mainPossible.map((prod, idx) => (
                    <button
                      key={`${prod.name}-${idx}`}
                      type="button"
                      onClick={() => handleSelectPossibleProduct(prod)}
                      className="px-2.5 py-1 rounded-lg bg-[#0b0c10] hover:bg-[#e0a96d] text-slate-200 hover:text-[#0b0c10] border border-[#e0a96d]/35 text-[11px] font-semibold transition-all cursor-pointer flex items-center gap-1.5"
                    >
                      <span>{prod.name}</span>
                      <span className="text-[9.5px] opacity-75">({prod.category})</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </div>

      {/* ===================================================================== */}
      {/* PANEL SÚPER: LISTA DE SÚPER + PRODUCTOS A NO COMPRAR (ANTI-ERROR)     */}
      {/* ("Al hacer mi lista de súper incluir los productos a NO comprar para  */}
      {/*  evitar comprarlos de nuevo por olvido")                              */}
      {/* ===================================================================== */}
      {isShoppingListOpen && (() => {
        const allAvailableStores = Array.from(new Set([
          ...storesPreset,
          ...safeItemsList.flatMap(it => [
            it.preferredStore,
            ...(it.stores || []).map(s => s.storeName)
          ]).filter(Boolean)
        ]));

        const shoppingItemsToBuy = safeItemsList
          .filter(it => {
            if (!it) return false;
            const isNeed = it.repurchaseVerdict === 'need_to_buy';
            const isLow = includeRunningLowInList && it.repurchaseVerdict === 'running_low';
            const isWish = includeWishlistInList && it.repurchaseVerdict === 'maybe';
            if (!isNeed && !isLow && !isWish) return false;

            if (shoppingStoreFilter !== 'All') {
              const normTarget = shoppingStoreFilter.toLowerCase().trim();
              const matchesPref = (it.preferredStore || '').toLowerCase().trim() === normTarget;
              const matchesStore = (it.stores || []).some(s => (s.storeName || '').toLowerCase().trim() === normTarget);
              const matchesPending = (it.pendingStores || []).some(ps => (ps.storeName || '').toLowerCase().trim() === normTarget);
              const hasNoStoreYet = !it.preferredStore && (it.stores || []).length === 0;
              return matchesPref || matchesStore || matchesPending || hasNoStoreYet;
            }
            return true;
          })
          .sort((a, b) => {
            const rank = { need_to_buy: 0, running_low: 1, maybe: 2 };
            return (rank[a.repurchaseVerdict] ?? 9) - (rank[b.repurchaseVerdict] ?? 9);
          });

        const filteredDoNotBuy = doNotBuyEntries.filter(entry => {
          if (doNotBuySearch.trim()) {
            const q = normalizeString(doNotBuySearch);
            const hay = normalizeString(`${entry.name} ${entry.variety} ${entry.reason} ${entry.category} ${entry.sourceLabel} ${(entry.stores || []).join(' ')}`);
            if (!hay.includes(q)) return false;
          }
          if (shoppingStoreFilter !== 'All') {
            // Always show global do-not-buy items without a specific store, or those matching the selected store (so user never forgets!)
            return true;
          }
          return true;
        });

        // Sort store-relevant do-not-buy entries first if a store filter is selected
        const sortedDoNotBuy = [...filteredDoNotBuy].sort((a, b) => {
          if (shoppingStoreFilter === 'All') return 0;
          const normTarget = shoppingStoreFilter.toLowerCase().trim();
          const aHere = (a.stores || []).some(s => s.toLowerCase().trim() === normTarget) ? 1 : 0;
          const bHere = (b.stores || []).some(s => s.toLowerCase().trim() === normTarget) ? 1 : 0;
          return bHere - aHere;
        });

        const quickBuyWarnings = findMatchingDoNotBuy(quickBuyName);
        const checkedCount = Object.keys(shoppingCheckedIds).filter(id => shoppingCheckedIds[id]).length;

        return (
          <div className="bg-[#171a24] border border-[#e0a96d]/35 p-5 sm:p-6 rounded-2xl space-y-5 animate-fade-in shadow-2xl">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div className="flex items-start sm:items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-gradient-to-tr from-[#e0a96d]/20 to-rose-500/20 text-[#e0a96d] border border-[#e0a96d]/35 shrink-0">
                  <ClipboardList className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-100 font-outfit flex items-center gap-2 flex-wrap">
                    <span>🛒 Mi Lista de Súper + Recordatorio de 🚫 NO Comprar</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Tu lista lista para ir al súper, mostrando siempre tus productos y marcas marcadas como <strong>No Comprar</strong> para que no los vuelvas a echar al carrito por error.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap self-end md:self-center">
                <button
                  type="button"
                  onClick={() => handleCopyShoppingList(shoppingItemsToBuy, sortedDoNotBuy)}
                  className="btn-rose-gold py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                  title="Copiar lista lista para WhatsApp o Notas incluyendo los productos a NO comprar"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copiar Lista {includeDoNotBuyInCopy && sortedDoNotBuy.length > 0 ? '(+ 🚫 No Comprar)' : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsShoppingListOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title="Cerrar Lista de Súper"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Filter & Copy Options Toolbar */}
            <div className="p-3 rounded-xl bg-[#0b0c10] border border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5">
                  <Store className="w-3.5 h-3.5 text-[#e0a96d]" />
                  <select
                    value={shoppingStoreFilter}
                    onChange={(e) => setShoppingStoreFilter(e.target.value)}
                    className="bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-xs font-semibold text-slate-200 focus:outline-none focus:border-[#e0a96d] cursor-pointer"
                  >
                    <option value="All">Todas las tiendas</option>
                    {allAvailableStores.map(st => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>

                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#171a24] border border-slate-800 text-[11px] font-semibold text-orange-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeRunningLowInList}
                    onChange={(e) => setIncludeRunningLowInList(e.target.checked)}
                    className="accent-orange-400 cursor-pointer"
                  />
                  <span>⚠️ Incluir &quot;Ya casi se acaba&quot; ({runningLowCount})</span>
                </label>

                <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#171a24] border border-slate-800 text-[11px] font-semibold text-purple-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={includeWishlistInList}
                    onChange={(e) => setIncludeWishlistInList(e.target.checked)}
                    className="accent-purple-400 cursor-pointer"
                  />
                  <span>✨ Incluir &quot;Por probar&quot;</span>
                </label>
              </div>

              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-950/35 border border-rose-500/35 text-[11px] font-bold text-rose-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeDoNotBuyInCopy}
                  onChange={(e) => setIncludeDoNotBuyInCopy(e.target.checked)}
                  className="accent-rose-500 cursor-pointer"
                />
                <span>🚫 Incluir &quot;NO COMPRAR&quot; al copiar lista</span>
              </label>
            </div>

            {/* Two-Column Interactive Layout: Left = Qué SÍ Comprar | Right = 🚫 NO Comprar (Anti-Error) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* COLUMN 1: QUÉ SÍ COMPRAR */}
              <div className="lg:col-span-7 bg-[#0b0c10] border border-amber-500/25 rounded-2xl p-4 space-y-3.5">
                <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-800 pb-2.5">
                  <h4 className="text-sm font-extrabold text-amber-300 font-outfit flex items-center gap-2">
                    <ShoppingCart className="w-4 h-4 text-amber-400" />
                    <span>🛒 Qué SÍ Comprar ({shoppingItemsToBuy.length})</span>
                  </h4>
                  {checkedCount > 0 && (
                    <button
                      type="button"
                      onClick={handleFinishCheckedShoppingItems}
                      className="px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-[11px] font-bold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Marcar {checkedCount} como Comprado(s)</span>
                    </button>
                  )}
                </div>

                {/* Quick Add to Shopping List + Real-time Anti-Error Warning */}
                <form onSubmit={handleQuickAddToShoppingList} className="space-y-2">
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={quickBuyName}
                      onChange={(e) => setQuickBuyName(e.target.value)}
                      placeholder="+ Agregar producto a tu lista de súper..."
                      className="flex-1 bg-[#171a24] border border-slate-700 focus:border-amber-400 rounded-lg py-1.5 px-3 text-xs text-slate-100 focus:outline-none"
                    />
                    <input
                      type="text"
                      list="stores-preset-list"
                      value={quickBuyStore}
                      onChange={(e) => setQuickBuyStore(e.target.value)}
                      placeholder="Tienda (opcional)"
                      className="sm:w-32 bg-[#171a24] border border-slate-700 focus:border-amber-400 rounded-lg py-1.5 px-2.5 text-xs text-slate-100 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-bold cursor-pointer shrink-0"
                    >
                      + Agregar
                    </button>
                  </div>

                  {/* LIVE ANTI-ERROR ALERT while typing! */}
                  {quickBuyWarnings.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-rose-950/60 border border-rose-500/60 text-rose-100 space-y-1 animate-fade-in">
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-rose-300">
                        <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" />
                        <span>🚨 ¡ALTO! Coincidencia con tu lista de NO COMPRAR:</span>
                      </div>
                      <ul className="space-y-0.5 text-[11px] pl-5 list-disc text-rose-200">
                        {quickBuyWarnings.slice(0, 3).map(w => (
                          <li key={w.id}>
                            <strong>{w.variety ? `${w.name} (${w.variety})` : w.name}</strong>
                            {w.reason ? ` — ${w.reason}` : ''}
                            <span className="text-[10px] text-rose-300/80 ml-1">[{w.sourceLabel}]</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </form>

                {/* Items to Buy List */}
                {shoppingItemsToBuy.length === 0 ? (
                  <div className="p-6 text-center rounded-xl bg-[#171a24]/60 border border-slate-800 space-y-1.5">
                    <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
                    <p className="text-xs font-bold text-slate-200">No tienes productos pendientes por comprar en este filtro.</p>
                    <p className="text-[11px] text-slate-400">
                      Agrega uno arriba o marca cualquier insumo del comparador como &quot;🛒 Necesito Comprar&quot;.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[430px] overflow-y-auto pr-1">
                    {shoppingItemsToBuy.map(item => {
                      const isChecked = Boolean(shoppingCheckedIds[item.id]);
                      const cheapest = getCheapestStore(item.stores);
                      const dislikedVars = Object.entries(item.varietyOpinions || {})
                        .filter(([, op]) => op && op.rating === 'disliked')
                        .map(([vName]) => vName);

                      return (
                        <div
                          key={item.id}
                          className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-2.5 ${
                            isChecked
                              ? 'bg-emerald-950/20 border-emerald-500/35 opacity-75'
                              : 'bg-[#171a24] border-slate-800 hover:border-amber-500/35'
                          }`}
                        >
                          <label className="flex items-start gap-2.5 flex-1 min-w-0 cursor-pointer select-none">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => setShoppingCheckedIds(prev => ({ ...prev, [item.id]: !prev[item.id] }))}
                              className="mt-1 accent-emerald-400 w-4 h-4 cursor-pointer shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className={`text-xs font-bold ${isChecked ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                                  {item.name}
                                </span>
                                {item.repurchaseVerdict === 'need_to_buy' && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35">
                                    🛒 Urgente
                                  </span>
                                )}
                                {item.repurchaseVerdict === 'running_low' && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-300 border border-orange-500/35">
                                    ⚠️ Ya casi
                                  </span>
                                )}
                                {item.repurchaseVerdict === 'maybe' && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-purple-500/20 text-purple-300 border border-purple-500/35">
                                    ✨ Por probar
                                  </span>
                                )}
                              </div>

                              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] text-slate-400">
                                {item.favoriteVariety && (
                                  <span className="text-amber-300 font-semibold">⭐ Favorita: {item.favoriteVariety}</span>
                                )}
                                {cheapest ? (
                                  <span className="text-emerald-300 font-semibold">
                                    🏪 Mejor: {cheapest.storeName} (${cheapest.priceNum.toFixed(2)})
                                  </span>
                                ) : item.preferredStore ? (
                                  <span className="text-slate-300">🏪 {item.preferredStore}</span>
                                ) : null}
                              </div>

                              {/* Inline warning if THIS product has specific brands/varieties marked as disliked */}
                              {dislikedVars.length > 0 && (
                                <div className="text-[10px] font-bold text-rose-300 bg-rose-950/40 border border-rose-500/35 rounded-md px-2 py-0.5 inline-flex items-center gap-1">
                                  <Ban className="w-3 h-3 text-rose-400 shrink-0" />
                                  <span>NO agarrar marca/variedad: {dislikedVars.join(', ')}</span>
                                </div>
                              )}
                            </div>
                          </label>

                          <button
                            type="button"
                            onClick={() => handleUpdateVerdict(item.id, 'no')}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer shrink-0 transition-colors"
                            title="Mover a 🚫 No volver a comprar"
                          >
                            <Ban className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* COLUMN 2: 🚫 NO COMPRAR (RECORDATORIO ANTI-ERROR EN EL SÚPER) */}
              <div className="lg:col-span-5 bg-rose-950/20 border-2 border-rose-500/40 rounded-2xl p-4 space-y-3.5">
                <div className="flex items-start justify-between gap-2 border-b border-rose-500/25 pb-2.5">
                  <div>
                    <h4 className="text-sm font-extrabold text-rose-300 font-outfit flex items-center gap-1.5">
                      <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                      <span>🚫 NO COMPRAR ({sortedDoNotBuy.length})</span>
                    </h4>
                    <p className="text-[10px] text-rose-200/80 mt-0.5">
                      Revisa esta lista antes de pagar para no volver a comprar productos o marcas que ya descartaste.
                    </p>
                  </div>
                </div>

                {/* Quick Search inside Do-Not-Buy list */}
                {doNotBuyEntries.length > 3 && (
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-rose-300/70 absolute left-2.5 top-2 pointer-events-none" />
                    <input
                      type="text"
                      value={doNotBuySearch}
                      onChange={(e) => setDoNotBuySearch(e.target.value)}
                      placeholder="Verificar si un producto está en NO COMPRAR..."
                      className="w-full bg-[#0b0c10] border border-rose-500/30 focus:border-rose-400 rounded-lg py-1.5 pl-8 pr-7 text-xs text-slate-100 focus:outline-none"
                    />
                    {doNotBuySearch && (
                      <button
                        type="button"
                        onClick={() => setDoNotBuySearch('')}
                        className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                )}

                {/* Quick Add directly to NO COMPRAR */}
                <form onSubmit={handleQuickAddToDoNotBuy} className="bg-[#0b0c10]/80 border border-rose-500/25 rounded-xl p-2.5 space-y-2">
                  <span className="text-[10px] font-bold text-rose-300 uppercase tracking-wider block">
                    + Anotar producto que NO debes volver a comprar:
                  </span>
                  <div className="flex flex-col sm:flex-row gap-1.5">
                    <input
                      type="text"
                      value={quickDoNotBuyName}
                      onChange={(e) => setQuickDoNotBuyName(e.target.value)}
                      placeholder="Nombre o marca (ej. Yogurt X...)"
                      className="flex-1 bg-[#171a24] border border-rose-500/25 focus:border-rose-400 rounded-lg py-1.5 px-2.5 text-xs text-slate-100 focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-200 border border-rose-500/45 text-xs font-bold cursor-pointer shrink-0"
                    >
                      🚫 Bloquear
                    </button>
                  </div>
                  <input
                    type="text"
                    value={quickDoNotBuyReason}
                    onChange={(e) => setQuickDoNotBuyReason(e.target.value)}
                    placeholder="Motivo (opcional: ej. Me dio alergia, muy dulce, mala calidad...)"
                    className="w-full bg-[#171a24] border border-slate-800 focus:border-rose-400 rounded-lg py-1.5 px-2.5 text-[11px] text-slate-200 focus:outline-none"
                  />
                </form>

                {/* Do-Not-Buy Cards */}
                {sortedDoNotBuy.length === 0 ? (
                  <div className="p-5 text-center rounded-xl bg-[#0b0c10]/60 border border-rose-500/20 space-y-1">
                    <p className="text-xs font-semibold text-rose-200">
                      {doNotBuySearch ? 'Sin coincidencias en tu lista de NO COMPRAR.' : 'Aún no tienes productos marcados como "No comprar".'}
                    </p>
                    <p className="text-[10px] text-slate-400">
                      Cualquier producto que marques como &quot;✕ No volver a comprar&quot; (en Alacena, Rutina Diaria o Mascota) aparecerá aquí automáticamente.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1">
                    {sortedDoNotBuy.map(entry => {
                      const matchesCurrentStore = shoppingStoreFilter !== 'All' &&
                        (entry.stores || []).some(s => s.toLowerCase().trim() === shoppingStoreFilter.toLowerCase().trim());

                      return (
                        <div
                          key={entry.id}
                          className={`p-3 rounded-xl border space-y-1.5 transition-all ${
                            matchesCurrentStore
                              ? 'bg-rose-950/55 border-rose-400/70 shadow-md'
                              : 'bg-[#0b0c10]/90 border-rose-500/30'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-extrabold text-rose-200 line-through decoration-rose-400/80">
                                  🚫 {entry.variety ? `${entry.name} — ${entry.variety}` : entry.name}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                                <span className="text-[9px] font-bold px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/35">
                                  {entry.sourceLabel}
                                </span>
                                {entry.stores && entry.stores.length > 0 && (
                                  <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded bg-slate-800 text-slate-300">
                                    🏪 {entry.stores.join(', ')}
                                  </span>
                                )}
                                {matchesCurrentStore && (
                                  <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-rose-500 text-white">
                                    ⚠️ Lo venden en {shoppingStoreFilter}
                                  </span>
                                )}
                              </div>
                            </div>

                            {entry.sourceType === 'household' && entry.householdItemId && (
                              <button
                                type="button"
                                onClick={() => handleUpdateVerdict(entry.householdItemId, 'maybe')}
                                className="px-2 py-1 rounded-md bg-[#171a24] hover:bg-slate-800 border border-slate-700 text-[10px] font-semibold text-slate-300 cursor-pointer shrink-0"
                                title="Quitar de NO comprar y mover a Por probar"
                              >
                                Quitar
                              </button>
                            )}
                          </div>

                          {entry.reason && (
                            <p className="text-[11px] text-rose-100/85 bg-rose-950/40 px-2.5 py-1.5 rounded-lg border border-rose-500/20 leading-relaxed">
                              💬 {entry.reason}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* PANEL LISTA CORTA: PRODUCTOS REGISTRADOS SIN PRECIO EN UNA TIENDA     */}
      {/* ("Lista muy sencilla y corta para que si selecciono una tienda me     */}
      {/*  diga qué productos tengo registrados pero no de esa tienda, para     */}
      {/*  verificar si lo encuentro y checar precios")                         */}
      {/* ===================================================================== */}
      {isMissingInStoreOpen && (() => {
        const allStoresList = Array.from(new Set([
          ...storesPreset,
          ...safeItemsList.flatMap(it => [
            ...(it.stores || []).map(s => s.storeName),
            ...(it.pendingStores || []).map(ps => ps.storeName)
          ]).filter(Boolean)
        ]));

        const cleanStore = String(missingStoreSelected || 'Costco').trim() || 'Costco';
        const normStore = cleanStore.toLowerCase();

        const countMissingForStore = (stName) => {
          const norm = String(stName || '').toLowerCase().trim();
          return safeItemsList.filter(it => {
            if (!it) return false;
            if (missingHideDoNotBuy && it.repurchaseVerdict === 'no') return false;
            const hasHere = (it.stores || []).some(s => (s.storeName || '').toLowerCase().trim() === norm);
            return !hasHere;
          }).length;
        };

        const missingItems = safeItemsList
          .filter(it => {
            if (!it) return false;
            if (missingHideDoNotBuy && it.repurchaseVerdict === 'no') return false;
            const hasHere = (it.stores || []).some(
              s => (s.storeName || '').toLowerCase().trim() === normStore
            );
            if (hasHere) return false;

            if (missingStoreCategory !== 'All' && it.category !== missingStoreCategory) {
              return false;
            }
            if (missingStoreSearch.trim()) {
              const matched = matchesFlexibleSearch(missingStoreSearch, [
                it.name,
                it.category,
                it.favoriteVariety,
                ...(it.subproducts || [])
              ]);
              if (!matched) return false;
            }
            return true;
          })
          .sort((a, b) => {
            // Prioritize urgent to buy first, then alphabetical for fast scanning in the aisle
            const aUrgent = (a.repurchaseVerdict === 'need_to_buy' || a.repurchaseVerdict === 'running_low') ? 0 : 1;
            const bUrgent = (b.repurchaseVerdict === 'need_to_buy' || b.repurchaseVerdict === 'running_low') ? 0 : 1;
            if (aUrgent !== bUrgent) return aUrgent - bUrgent;
            return String(a.name || '').localeCompare(String(b.name || ''), 'es');
          });

        const handleCopyShortMissingList = () => {
          const lines = [
            `🔍 POR VERIFICAR EN ${cleanStore.toUpperCase()} (${missingItems.length})`,
            ...missingItems.map(it => {
              const best = getCheapestStore(it.stores);
              const fav = it.favoriteVariety ? ` [${it.favoriteVariety}]` : '';
              const ref = best ? ` — Ref: $${best.priceNum.toFixed(0)} en ${best.storeName}` : '';
              const mark = missingCheckedIds[`${normStore}:${it.id}`] ? '✅' : '⬜';
              return `${mark} ${it.name}${fav}${ref}`;
            })
          ];
          const text = lines.join('\n');
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text)
              .then(() => showToast('success', '📋 Lista Corta Copiada', `${missingItems.length} productos sin precio en ${cleanStore} copiados.`))
              .catch(() => window.prompt('Copia tu lista corta:', text));
          } else {
            window.prompt('Copia tu lista corta:', text);
          }
        };

        return (
          <div className="bg-[#171a24] border border-indigo-500/35 p-4 sm:p-5 rounded-2xl space-y-4 animate-fade-in shadow-2xl">
            {/* Compact Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 shrink-0">
                  <Search className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-slate-100 font-outfit">
                    🔍 Lista Corta: Productos sin precio en <span className="text-indigo-300">{cleanStore}</span> ({missingItems.length})
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Elige una tienda y revisa rápido qué productos ya registrados aún no tienen precio ahí. Al guardar su precio se quitan solos.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                {missingItems.length > 0 && (
                  <button
                    type="button"
                    onClick={handleCopyShortMissingList}
                    className="px-3 py-1.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-200 border border-indigo-500/40 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar lista</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsMissingInStoreOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title="Cerrar lista corta"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Compact Store Picker Row */}
            <div className="flex flex-wrap items-center gap-1.5">
              {allStoresList.map(stName => {
                const active = stName.toLowerCase().trim() === normStore;
                const missingCnt = countMissingForStore(stName);
                return (
                  <button
                    key={stName}
                    type="button"
                    onClick={() => setMissingStoreSelected(stName)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                      active
                        ? 'bg-indigo-500 text-white border-indigo-400 shadow'
                        : 'bg-[#0b0c10] text-slate-300 hover:text-white border-slate-800 hover:border-indigo-500/40'
                    }`}
                  >
                    <span>{stName}</span>
                    <span className={`text-[10px] px-1.5 rounded-full font-extrabold ${
                      active ? 'bg-black/25 text-white' : 'bg-slate-800 text-indigo-300'
                    }`}>
                      {missingCnt}
                    </span>
                  </button>
                );
              })}

              <input
                type="text"
                list="stores-preset-list"
                value={missingStoreSelected}
                onChange={(e) => setMissingStoreSelected(e.target.value)}
                placeholder="Otra tienda..."
                className="w-32 bg-[#0b0c10] border border-indigo-500/30 focus:border-indigo-400 rounded-lg py-1 px-2 text-xs text-slate-100 focus:outline-none"
              />
            </div>

            {/* Tiny Filter Row */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[160px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                <input
                  type="text"
                  value={missingStoreSearch}
                  onChange={(e) => setMissingStoreSearch(e.target.value)}
                  placeholder="Filtrar producto..."
                  className="w-full bg-[#0b0c10] border border-slate-800 focus:border-indigo-400 rounded-lg py-1.5 pl-8 pr-7 text-xs text-slate-100 focus:outline-none"
                />
                {missingStoreSearch && (
                  <button
                    type="button"
                    onClick={() => setMissingStoreSearch('')}
                    className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={missingStoreCategory}
                onChange={(e) => setMissingStoreCategory(e.target.value)}
                className="bg-[#0b0c10] border border-slate-800 rounded-lg py-1.5 px-2.5 text-xs text-slate-200 focus:outline-none focus:border-indigo-400 cursor-pointer"
              >
                <option value="All">Todas las categorías</option>
                {categories.filter(c => c !== 'All').map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <label className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#0b0c10] border border-slate-800 text-[11px] font-semibold text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={missingHideDoNotBuy}
                  onChange={(e) => setMissingHideDoNotBuy(e.target.checked)}
                  className="accent-indigo-400 cursor-pointer"
                />
                <span>Ocultar &quot;No comprar&quot;</span>
              </label>
            </div>

            {/* Ultra-Short & Clean 1-Line-Per-Product Checklist */}
            {missingItems.length === 0 ? (
              <div className="p-6 text-center rounded-xl bg-[#0b0c10] border border-slate-800 space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-400 mx-auto" />
                <p className="text-xs font-bold text-slate-200">
                  ¡Ya tienes precios registrados en {cleanStore} para todos tus productos de este filtro!
                </p>
              </div>
            ) : (
              <div className="bg-[#0b0c10] border border-slate-800 rounded-xl divide-y divide-slate-800/80 max-h-[380px] overflow-y-auto">
                {missingItems.map(item => {
                  const checkKey = `${normStore}:${item.id}`;
                  const isTicked = Boolean(missingCheckedIds[checkKey]);
                  const cheapestOther = getCheapestStore(item.stores);
                  const isUrgent = item.repurchaseVerdict === 'need_to_buy' || item.repurchaseVerdict === 'running_low';

                  return (
                    <div
                      key={item.id}
                      className={`px-3 py-2 flex items-center justify-between gap-2.5 transition-colors hover:bg-[#171a24]/70 ${
                        isTicked ? 'opacity-50' : ''
                      }`}
                    >
                      <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={isTicked}
                          onChange={() => setMissingCheckedIds(prev => ({ ...prev, [checkKey]: !prev[checkKey] }))}
                          className="accent-indigo-400 w-3.5 h-3.5 cursor-pointer shrink-0"
                        />
                        <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <span className={`text-xs font-bold truncate ${isTicked ? 'line-through text-slate-400' : 'text-slate-100'}`}>
                            {item.name}
                          </span>
                          {item.favoriteVariety && (
                            <span className="text-[10px] text-amber-300 font-semibold truncate">
                              ({item.favoriteVariety})
                            </span>
                          )}
                          {isUrgent && (
                            <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 border border-amber-500/35 shrink-0">
                              🛒
                            </span>
                          )}
                          {item.repurchaseVerdict === 'no' && (
                            <span className="text-[9px] font-extrabold px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 border border-rose-500/35 shrink-0">
                              🚫 No comprar
                            </span>
                          )}
                        </div>
                      </label>

                      <div className="flex items-center gap-2 shrink-0">
                        <span className="hidden sm:inline text-[11px] text-slate-400 font-medium">
                          {cheapestOther
                            ? `Ref: $${cheapestOther.priceNum.toFixed(0)} en ${cheapestOther.storeName}`
                            : 'Sin precio aún'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleOpenInStoreChecker({
                            item,
                            storeName: cleanStore,
                            variety: item.favoriteVariety || ''
                          })}
                          className="px-2.5 py-1 rounded-lg bg-[#e0a96d]/15 hover:bg-[#e0a96d] text-[#e0a96d] hover:text-[#0b0c10] border border-[#e0a96d]/40 text-[11px] font-bold cursor-pointer transition-colors"
                          title={`Checar y comparar precio de "${item.name}" en ${cleanStore}`}
                        >
                          💲 Checar
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* ===================================================================== */}
      {/* PANEL 0: ESCÁNER DE TICKET DE COMPRA CON IA                           */}
      {/* ("Tomar foto al ticket y sugerir agregar producto o actualizar precio")*/}
      {/* ===================================================================== */}
      {isReceiptScannerOpen && (
        <div className="bg-[#171a24] border border-sky-500/35 p-5 sm:p-6 rounded-2xl space-y-5 animate-fade-in shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className={`p-2.5 rounded-xl border ${
                receiptScanMode === 'price_tag'
                  ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                  : 'bg-sky-500/15 text-sky-300 border-sky-500/30'
              }`}>
                {receiptScanMode === 'price_tag' ? <Camera className="w-5 h-5" /> : <Receipt className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-100 font-outfit">
                  {receiptScanMode === 'price_tag'
                    ? '📷 Escáner de Foto de Precios (Anaquel / Etiqueta) IA'
                    : '🧾 Escáner de Ticket de Compra IA — Actualizar Precios y Agregar Productos'}
                </h3>
                <p className="text-xs text-slate-400">
                  {receiptScanMode === 'price_tag'
                    ? 'Sube una foto de un precio o etiqueta de anaquel: detecta producto(s) y precio automáticamente, y si no se ve la tienda te pregunta cuál es.'
                    : 'Sube la foto de tu ticket y la IA detectará automáticamente qué productos subieron/bajaron de precio, en qué tienda nueva compraste o qué artículos nuevos conviene agregar.'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsReceiptScannerOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
              title="Cerrar escáner"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Upload Area + Store/Date Header */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center bg-[#0b0c10] border border-slate-800 rounded-xl p-4">
            <div className="lg:col-span-5 flex items-center gap-3">
              {receiptImage && (
                <div className="relative w-16 h-20 rounded-lg overflow-hidden border border-sky-500/40 shrink-0">
                  <img src={receiptImage} alt="Foto escaneada" className="w-full h-full object-cover" />
                </div>
              )}
              <div className="flex-1 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    disabled={isScanningReceipt}
                    onClick={() => priceTagFileInputRef.current?.click()}
                    className={`py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md disabled:opacity-60 ${
                      receiptScanMode === 'price_tag'
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-[#0b0c10]'
                        : 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                    }`}
                  >
                    {isScanningReceipt && receiptScanMode === 'price_tag' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Leyendo Precio...</span>
                      </>
                    ) : (
                      <>
                        <Camera className="w-3.5 h-3.5" />
                        <span>📷 Foto de Precio</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={isScanningReceipt}
                    onClick={() => receiptFileInputRef.current?.click()}
                    className={`py-2 px-3 rounded-xl text-[11px] font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all shadow-md disabled:opacity-60 ${
                      receiptScanMode === 'receipt'
                        ? 'bg-sky-500 hover:bg-sky-400 text-[#0b0c10]'
                        : 'bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/40'
                    }`}
                  >
                    {isScanningReceipt && receiptScanMode === 'receipt' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Leyendo Ticket...</span>
                      </>
                    ) : (
                      <>
                        <Receipt className="w-3.5 h-3.5" />
                        <span>🧾 Foto de Ticket</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-[10px] text-slate-400">
                  Funciona con etiquetas de anaquel, letreros de precio, capturas en línea y tickets de Costco, Sam&apos;s, Walmart, Aurrera, 3B, Chedraui, Soriana, HEB, Farmacias, etc.
                </p>
              </div>
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={`block text-[10px] font-bold uppercase mb-1 ${
                  (receiptStoreNeedsPrompt || !receiptStoreName.trim()) ? 'text-amber-300' : 'text-slate-400'
                }`}>
                  🏪 {receiptScanMode === 'price_tag' ? 'Tienda del Precio' : 'Tienda del Ticket'}
                  {(receiptStoreNeedsPrompt || !receiptStoreName.trim()) && ' (Requerida)'}
                </label>
                <input
                  ref={receiptStoreInputRef}
                  type="text"
                  list="stores-preset-list"
                  value={receiptStoreName}
                  onChange={(e) => handleUpdateReceiptStoreName(e.target.value)}
                  placeholder="¿En qué tienda viste este precio? Ej. Costco..."
                  className={`w-full bg-[#171a24] rounded-lg py-2 px-3 text-slate-100 text-xs font-semibold focus:outline-none transition-all ${
                    (receiptStoreNeedsPrompt || !receiptStoreName.trim())
                      ? 'border-2 border-amber-400 ring-2 ring-amber-400/25 focus:border-amber-300'
                      : 'border border-sky-500/30 focus:border-sky-400'
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-400 uppercase mb-1">
                  📅 {receiptScanMode === 'price_tag' ? 'Fecha del Precio' : 'Fecha del Ticket'}
                </label>
                <input
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-2 px-3 text-slate-100 text-xs font-semibold focus:outline-none focus:border-sky-400"
                />
              </div>
            </div>
          </div>

          {/* Ask user which store it is when NOT visible in the photo */}
          {(receiptStoreNeedsPrompt || (receiptImage && !receiptStoreName.trim())) && (
            <div className="p-4 rounded-xl bg-amber-500/15 border-2 border-amber-400/60 space-y-2.5 shadow-lg">
              <div className="flex items-start gap-2.5">
                <Store className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <p className="text-xs sm:text-sm font-extrabold text-amber-200">
                    🏪 ¿De qué tienda es esta foto?
                  </p>
                  <p className="text-[11px] text-amber-100/90 leading-relaxed">
                    {receiptStoreHint || 'No alcancé a ver el nombre de la tienda en la imagen.'}{' '}
                    <strong>Elige una tienda abajo (o escríbela arriba)</strong> para comparar con tus registros y guardar el precio correctamente:
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {storesPreset.map(st => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleUpdateReceiptStoreName(st)}
                    className="px-2.5 py-1 rounded-lg bg-[#0b0c10] hover:bg-amber-400 text-amber-200 hover:text-[#0b0c10] border border-amber-400/45 text-[11px] font-bold transition-all cursor-pointer"
                  >
                    + {st}
                  </button>
                ))}
              </div>
            </div>
          )}

          {receiptSummaryNote && (
            <div className="p-3 rounded-xl bg-sky-500/10 border border-sky-500/25 text-xs text-sky-200 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{receiptSummaryNote}</span>
            </div>
          )}

          {/* Suggestions Summary & Review Table */}
          {(() => {
            const doubtCount = receiptRows.filter(r => r.needsClarification).length;
            const changedCount = receiptRows.filter(r => r.suggestionType === 'price_changed').length;
            const newStoreCount = receiptRows.filter(r => r.suggestionType === 'new_store').length;
            const newProdCount = receiptRows.filter(r => r.suggestionType === 'new_product').length;
            const sameCount = receiptRows.filter(r => r.suggestionType === 'same_price').length;
            const selectedCount = receiptRows.filter(r => r.selected && !r.needsClarification).length;

            return (
              <div className="space-y-3">
                {doubtCount > 0 && (
                  <div className="p-3.5 rounded-xl bg-amber-500/15 border border-amber-500/45 text-xs text-amber-100 flex items-start gap-2.5 shadow-md">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="space-y-0.5">
                      <span className="font-extrabold text-amber-300 block">
                        ❓ Hay {doubtCount} producto(s) con códigos o abreviaturas dudosas en el ticket
                      </span>
                      <span className="text-[11px] text-amber-100/90 leading-relaxed block">
                        Para que no queden códigos sin sentido en tu comparador, <strong>no se subirán automáticamente</strong>. Dinos qué producto son (escribe su nombre real, elige una sugerencia o vincúlalos con uno existente) y pulsa <strong>&quot;✓ Confirmar&quot;</strong>, o quítalos si no deseas guardarlos.
                      </span>
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                    {doubtCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 text-rose-200 border border-rose-500/45">
                        ❓ Dudas por aclarar: {doubtCount}
                      </span>
                    )}
                    <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      💰 Precios actualizados: {changedCount}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                      🏪 Nuevas tiendas: {newStoreCount}
                    </span>
                    <span className="px-2.5 py-1 rounded-lg bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      🆕 Productos nuevos: {newProdCount}
                    </span>
                    {sameCount > 0 && (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-400 border border-slate-700">
                        ✅ Mismo precio: {sameCount}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={handleAddManualReceiptRow}
                    className="text-[11px] font-bold px-3 py-1.5 rounded-lg bg-[#0b0c10] hover:bg-slate-800 text-slate-200 border border-slate-700 cursor-pointer flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5 text-sky-400" />
                    <span>Agregar renglón del ticket</span>
                  </button>
                </div>

                {receiptRows.length > 0 ? (
                  <div className="space-y-2.5 max-h-[440px] overflow-y-auto pr-1">
                    {receiptRows.map(row => {
                      const isUp = row.priceDiff !== null && row.priceDiff > 0;
                      const isDoubt = Boolean(row.needsClarification);
                      const badgeMeta = isDoubt
                        ? {
                            label: '❓ Duda / Código en ticket — Confirmar qué producto es (No se subirá tal cual)',
                            cls: 'bg-amber-500/20 text-amber-200 border-amber-400/50'
                          }
                        : row.suggestionType === 'price_changed'
                        ? {
                            label: isUp
                              ? `📈 Subió +$${Math.abs(row.priceDiff).toFixed(2)} (antes $${row.previousPrice?.toFixed(2)})`
                              : `📉 Bajó -$${Math.abs(row.priceDiff).toFixed(2)} (antes $${row.previousPrice?.toFixed(2)})`,
                            cls: isUp
                              ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                              : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          }
                        : row.suggestionType === 'new_store'
                        ? {
                            label: row.wasPendingStore
                              ? '🏪 ¡Tienda Pendiente Verificada!'
                              : '🏪 Agregar tienda a producto existente',
                            cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                          }
                        : row.suggestionType === 'same_price'
                        ? {
                            label: `✅ Mismo precio ($${row.previousPrice?.toFixed(2)})`,
                            cls: 'bg-slate-800 text-slate-400 border-slate-700'
                          }
                        : {
                            label: row.userConfirmed
                              ? '✅ Confirmado por ti — Agregar como producto nuevo'
                              : '🆕 Sugerencia: Agregar como producto nuevo',
                            cls: 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                          };

                      return (
                        <div
                          key={row.id}
                          className={`p-3 rounded-xl border transition-all space-y-2.5 ${
                            isDoubt
                              ? 'bg-amber-950/20 border-amber-500/60 shadow-md'
                              : row.selected
                              ? 'bg-[#0b0c10] border-sky-500/40'
                              : 'bg-[#0b0c10]/50 border-slate-800/80 opacity-65'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className={`flex items-center gap-2 ${isDoubt ? 'cursor-not-allowed' : 'cursor-pointer'}`}>
                              <input
                                type="checkbox"
                                checked={Boolean(row.selected) && !isDoubt}
                                disabled={isDoubt}
                                title={isDoubt ? 'Primero confirma qué producto es este código/abreviatura' : 'Incluir al aplicar'}
                                onChange={(e) => handleUpdateReceiptRowField(row.id, { selected: e.target.checked })}
                                className="rounded border-slate-600 text-sky-400 focus:ring-sky-400 disabled:opacity-40"
                              />
                              <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${badgeMeta.cls}`}>
                                {badgeMeta.label}
                              </span>
                            </label>

                            <div className="flex items-center gap-2">
                              {row.promoNote && (
                                <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-500/40 text-[10px] font-bold">
                                  🏷️ {row.promoNote}
                                </span>
                              )}
                              {row.rawTicketText && (
                                <span className="text-[10px] text-slate-400 font-mono truncate max-w-[200px]" title={row.rawTicketText}>
                                  {receiptScanMode === 'price_tag' ? 'Etiqueta:' : 'Ticket:'} &quot;{row.rawTicketText}&quot;
                                </span>
                              )}
                              {!isDoubt && (
                                <button
                                  type="button"
                                  onClick={() => handleApplySingleReceiptRow(row)}
                                  className="text-[10px] font-extrabold px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500 text-emerald-300 hover:text-[#0b0c10] border border-emerald-500/35 cursor-pointer transition-all flex items-center gap-1 shrink-0"
                                  title="Guardar solo este artículo en el comparador"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Guardar este</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setReceiptRows(prev => prev.filter(r => r.id !== row.id))}
                                className="text-slate-500 hover:text-rose-400 cursor-pointer p-1"
                                title="Quitar / Omitir renglón"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Doubt / Clarification Prompt Banner inside the Row */}
                          {isDoubt && (
                            <div className="p-2.5 rounded-lg bg-[#0b0c10]/90 border border-amber-500/35 space-y-2">
                              <p className="text-[11px] text-amber-200 leading-relaxed flex items-start gap-1.5">
                                <HelpCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                                <span>{row.clarificationQuestion}</span>
                              </p>

                              {Array.isArray(row.possibleInterpretations) && row.possibleInterpretations.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-[10px] text-slate-400 font-semibold">¿Te refieres a alguno de estos?</span>
                                  {row.possibleInterpretations.map((guess, gIdx) => (
                                    <button
                                      key={gIdx}
                                      type="button"
                                      onClick={() => handleConfirmReceiptRowName(row.id, guess)}
                                      className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-500/15 hover:bg-amber-500 text-amber-200 hover:text-[#0b0c10] border border-amber-500/40 cursor-pointer transition-all"
                                    >
                                      ✨ Usar &quot;{guess}&quot;
                                    </button>
                                  ))}
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                                <button
                                  type="button"
                                  onClick={() => handleConfirmReceiptRowName(row.id)}
                                  className="text-[10px] font-extrabold px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-300 hover:text-[#0b0c10] border border-emerald-500/40 cursor-pointer transition-all flex items-center gap-1"
                                >
                                  <Check className="w-3 h-3" />
                                  <span>Confirmar nombre editado abajo</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setReceiptRows(prev => prev.filter(r => r.id !== row.id))}
                                  className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-300 border border-slate-700 cursor-pointer transition-all"
                                >
                                  Omitir este renglón
                                </button>
                              </div>
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                            <div className="sm:col-span-3">
                              <label className="block text-[9px] text-slate-500 uppercase font-bold mb-0.5">Acción / Vincular</label>
                              <select
                                value={row.matchedItemId || '__NEW__'}
                                onChange={(e) => handleUpdateReceiptRowField(row.id, { matchedItemId: e.target.value })}
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2 text-[11px] text-slate-200 focus:outline-none"
                              >
                                <option value="__NEW__">🆕 Crear Producto Nuevo</option>
                                {safeItemsList.map(it => (
                                  <option key={it.id} value={it.id}>
                                    🔗 Actualizar: {it.name}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-3">
                              <label className="block text-[9px] text-slate-500 uppercase font-bold mb-0.5">Producto</label>
                              <input
                                type="text"
                                value={row.name}
                                onChange={(e) => handleUpdateReceiptRowField(row.id, { name: e.target.value })}
                                placeholder="Nombre del producto"
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2 text-[11px] text-slate-100 focus:outline-none focus:border-sky-400"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[9px] text-slate-500 uppercase font-bold mb-0.5">Marca / Variedad</label>
                              <input
                                type="text"
                                value={row.variety}
                                onChange={(e) => handleUpdateReceiptRowField(row.id, { variety: e.target.value })}
                                placeholder="Ej. Oikos 900g"
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2 text-[11px] text-slate-100 focus:outline-none focus:border-sky-400"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="block text-[9px] text-slate-500 uppercase font-bold mb-0.5">Precio ($)</label>
                              <input
                                type="number"
                                step="0.01"
                                value={row.price}
                                onChange={(e) => handleUpdateReceiptRowField(row.id, { price: e.target.value })}
                                placeholder="0.00"
                                className="w-full bg-[#171a24] border border-sky-500/30 rounded-lg py-1.5 px-2 text-[11px] text-[#e0a96d] font-bold focus:outline-none focus:border-sky-400"
                              />
                            </div>

                            <div className="sm:col-span-2 grid grid-cols-2 gap-1">
                              <div>
                                <label className="block text-[9px] text-slate-500 uppercase font-bold mb-0.5">Cant.</label>
                                <input
                                  type="number"
                                  min="1"
                                  step="any"
                                  value={row.quantity}
                                  onChange={(e) => handleUpdateReceiptRowField(row.id, { quantity: e.target.value })}
                                  className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-1.5 text-[11px] text-slate-100 focus:outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[9px] text-slate-500 uppercase font-bold mb-0.5">Cat.</label>
                                <select
                                  value={row.category}
                                  onChange={(e) => handleUpdateReceiptRowField(row.id, { category: e.target.value })}
                                  className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-1 text-[10px] text-slate-200 focus:outline-none"
                                >
                                  {categories.filter(c => c !== 'All').map(c => (
                                    <option key={c} value={c}>{c}</option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="p-6 rounded-xl bg-[#0b0c10]/60 border border-dashed border-slate-700 text-center text-xs text-slate-400">
                    {receiptScanMode === 'price_tag'
                      ? 'Sube la foto de un precio o etiqueta de anaquel arriba para detectarlo y agregarlo al comparador automáticamente.'
                      : 'Sube la foto de tu ticket arriba para detectar productos y cambios de precio automáticamente.'}
                  </div>
                )}

                {receiptRows.length > 0 && (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-slate-800">
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={receiptMarkBought}
                        onChange={(e) => setReceiptMarkBought(e.target.checked)}
                        className="rounded border-slate-600 text-emerald-400 focus:ring-emerald-400"
                      />
                      <span>Si un producto estaba en &quot;🛒 Por Comprar / ⚠️ Ya casi&quot;, marcarlo como &quot;🏠 Ya tengo&quot;</span>
                    </label>

                    <div className="flex items-center gap-2 justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setReceiptRows([]);
                          setReceiptImage('');
                          setReceiptSummaryNote('');
                          setReceiptStoreNeedsPrompt(false);
                          setReceiptStoreHint('');
                        }}
                        className="px-3.5 py-2 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer"
                      >
                        Limpiar
                      </button>
                      <button
                        type="button"
                        onClick={handleApplyReceiptSuggestions}
                        disabled={selectedCount === 0}
                        className="btn-rose-gold px-5 py-2 rounded-xl text-xs font-extrabold cursor-pointer shadow-lg disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Check className="w-4 h-4" />
                        <span>Aplicar {selectedCount} Sugerencia(s) al Comparador</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* ===================================================================== */}
      {/* PANEL 1: BUSCADOR DE SUGERENCIAS DE TIENDAS Y EQUIVALENTES            */}
      {/* ("Buscar sugerencias o tiendas donde puedan vender un producto o       */}
      {/*  equivalente, no necesariamente para agregar pero sí para ir a        */}
      {/*  verificar el precio")                                                */}
      {/* ===================================================================== */}
      {isExploringStores && (
        <div className="bg-[#171a24] border border-[#e0a96d]/30 p-5 sm:p-6 rounded-2xl space-y-5 animate-fade-in shadow-2xl">
          <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3.5">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-[#e0a96d]/15 text-[#e0a96d] border border-[#e0a96d]/30">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-100 font-outfit">
                  ¿Dónde venden este producto o equivalente? (Guía para ir a verificar precios)
                </h3>
                <p className="text-xs text-slate-400">
                  Explora en qué tiendas buscar un producto o marcas equivalentes sin inventar precios. Anótalas en tu lista de "Por verificar" para cuando visites la tienda.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsExploringStores(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
              title="Cerrar buscador de sugerencias"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search bar & Compact Searchable Product Selector for store suggestions */}
          {(() => {
            const categoryFilteredExplorerItems = safeItemsList.filter(it =>
              explorerCategory === 'All' || it.category === explorerCategory
            );

            // Filter by search query unless the query exactly matches the currently selected item's name
            const isExactSelectedName = explorerTargetItem &&
              normalizeString(explorerQuery.trim()) === normalizeString(explorerTargetItem.name || '');
            const activeQueryText = isExactSelectedName ? '' : explorerQuery.trim();

            // Primary matches within the selected category, sorted by relevance ("mas" === "más" -> "Máscara Facial LED..." #1)
            let searchableRegisteredItems = categoryFilteredExplorerItems
              .filter(it => !activeQueryText || scoreHouseholdItemSearch(activeQueryText, it) > 0)
              .sort((a, b) => {
                if (!activeQueryText) return 0;
                return scoreHouseholdItemSearch(activeQueryText, b) - scoreHouseholdItemSearch(activeQueryText, a);
              });

            // If typing a query while a specific category is selected, also include matches from other categories so nothing is hidden
            if (activeQueryText && explorerCategory !== 'All') {
              const otherCatMatches = safeItemsList
                .filter(it => it.category !== explorerCategory && scoreHouseholdItemSearch(activeQueryText, it) > 0)
                .sort((a, b) => scoreHouseholdItemSearch(activeQueryText, b) - scoreHouseholdItemSearch(activeQueryText, a));
              if (otherCatMatches.length > 0) {
                searchableRegisteredItems = [...searchableRegisteredItems, ...otherCatMatches];
              }
            }

            // Suggested possible products for any query (excluding ones that identically match an already registered product name)
            const registeredNormSet = new Set(searchableRegisteredItems.map(it => normalizeString(it.name)));
            const suggestedProductsForQuery = explorerQuery.trim().length >= 2
              ? (suggestPossibleProducts(explorerQuery.trim(), explorerCategory) || []).filter(
                  p => !registeredNormSet.has(normalizeString(p.name))
                )
              : [];

            return (
              <div ref={explorerDropdownRef} className="space-y-2.5">
                <form onSubmit={handleSearchStoreSuggestions} className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6 relative">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="block text-[11px] font-semibold text-slate-400">
                        Producto o insumo que deseas buscar o comparar
                      </label>
                      <button
                        type="button"
                        onClick={() => setIsExplorerProductPickerOpen(prev => !prev)}
                        className="text-[11px] font-bold text-[#e0a96d] hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>
                          📂 Mis productos {explorerCategory !== 'All' ? `en ${explorerCategory}` : 'registrados'} ({categoryFilteredExplorerItems.length})
                        </span>
                        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isExplorerProductPickerOpen ? 'rotate-180' : ''}`} />
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
                      <input
                        type="text"
                        placeholder={
                          explorerCategory === 'All'
                            ? 'Busca con o sin acentos (ej. mas, más, papel, jabon, jamon)...'
                            : `Busca en ${explorerCategory} (${categoryFilteredExplorerItems.length}) o escribe ej. mas, papel...`
                        }
                        value={explorerQuery}
                        onFocus={() => setIsExplorerProductPickerOpen(true)}
                        onChange={(e) => {
                          const val = e.target.value;
                          setExplorerQuery(val);
                          setIsExplorerProductPickerOpen(true);
                          if (explorerTargetItem && normalizeString(val) !== normalizeString(explorerTargetItem.name || '')) {
                            setExplorerTargetItem(null);
                          }
                          if (val.trim().length >= 2) {
                            const effCat = explorerCategory === 'All' ? '' : explorerCategory;
                            setStoreSuggestionsResult(generateFallbackStoreSuggestions(val.trim(), effCat));
                          } else if (!val.trim()) {
                            setStoreSuggestionsResult(null);
                          }
                        }}
                        className="w-full bg-[#0b0c10] border border-[#e0a96d]/25 rounded-xl py-2.5 pl-9 pr-16 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                      />

                      <div className="absolute right-2 top-1.5 flex items-center gap-1">
                        {explorerQuery && (
                          <button
                            type="button"
                            onClick={() => {
                              setExplorerQuery('');
                              setExplorerTargetItem(null);
                              setStoreSuggestionsResult(null);
                              setIsExplorerProductPickerOpen(true);
                            }}
                            className="p-1 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                            title="Limpiar búsqueda"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setIsExplorerProductPickerOpen(prev => !prev)}
                          className={`p-1 rounded-lg transition-colors cursor-pointer ${
                            isExplorerProductPickerOpen
                              ? 'bg-[#e0a96d]/20 text-[#e0a96d]'
                              : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                          }`}
                          title="Ver lista desplegable de tus productos registrados y sugerencias"
                        >
                          <ChevronDown className={`w-4 h-4 transition-transform ${isExplorerProductPickerOpen ? 'rotate-180' : ''}`} />
                        </button>
                      </div>
                    </div>

                    {/* Compact Searchable Dropdown: 1st Registered Products (so "Máscara Facial LED..." is always at the top!), 2nd Suggested Possible Products */}
                    {isExplorerProductPickerOpen && (
                      <div className="absolute z-30 left-0 right-0 mt-1.5 bg-[#0b0c10] border border-[#e0a96d]/40 rounded-xl shadow-2xl overflow-hidden animate-fade-in">
                        <div className="px-3 py-2 bg-[#171a24] border-b border-slate-800 flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10.5px] font-bold uppercase tracking-wider text-slate-300">
                            {explorerCategory === 'All'
                              ? `Tus productos registrados (${searchableRegisteredItems.length})`
                              : `Categoría: ${explorerCategory} (${searchableRegisteredItems.length})`}
                          </span>
                          <div className="flex items-center gap-1 flex-wrap">
                            {categories.map(cat => {
                              const countInCat = cat === 'All'
                                ? safeItemsList.length
                                : safeItemsList.filter(i => i.category === cat).length;
                              if (cat !== 'All' && countInCat === 0 && explorerCategory !== cat) return null;
                              return (
                                <button
                                  key={cat}
                                  type="button"
                                  onClick={() => handleExplorerCategoryChange(cat)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold cursor-pointer transition-all ${
                                    explorerCategory === cat
                                      ? 'bg-[#e0a96d] text-[#0b0c10]'
                                      : 'bg-[#0b0c10] text-slate-400 hover:text-slate-200 border border-slate-800'
                                  }`}
                                >
                                  {cat === 'All' ? 'Todas' : cat} ({countInCat})
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <div className="max-h-80 overflow-y-auto divide-y divide-slate-800/70 custom-scrollbar">
                          {/* Section 1: User's already registered products FIRST so "Máscara Facial LED de Luz Roja" appears at the very top */}
                          {searchableRegisteredItems.length === 0 ? (
                            <div className="p-3 text-center space-y-1.5">
                              <p className="text-[11px] text-slate-400">
                                {explorerQuery.trim()
                                  ? `Aún no tienes "${explorerQuery.trim()}" en tus productos registrados. Elige una sugerencia abajo.`
                                  : `No tienes productos registrados en la categoría ${explorerCategory}.`}
                              </p>
                              {explorerCategory !== 'All' && (
                                <button
                                  type="button"
                                  onClick={() => handleExplorerCategoryChange('All')}
                                  className="text-[11px] font-bold text-[#e0a96d] hover:underline cursor-pointer"
                                >
                                  Ver todas las categorías ({safeItemsList.length} productos)
                                </button>
                              )}
                            </div>
                          ) : (
                            <div>
                              <div className="px-3 py-1.5 bg-emerald-500/10 text-[10px] font-bold uppercase tracking-wider text-emerald-300 flex items-center justify-between">
                                <span>✓ En tus productos ya registrados ({searchableRegisteredItems.length}):</span>
                                {activeQueryText && (
                                  <span className="text-[9.5px] font-normal text-emerald-200/80">
                                    Coincidencias con y sin acentos
                                  </span>
                                )}
                              </div>
                              {searchableRegisteredItems.map(it => {
                                const isSelected = explorerTargetItem?.id === it.id;
                                const storesCount = (it.stores || []).length;
                                const pendingCount = (it.pendingStores || []).length;
                                return (
                                  <button
                                    key={it.id}
                                    type="button"
                                    onClick={() => handleOpenStoreExplorer(it)}
                                    className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#e0a96d]/15 text-[#e0a96d]'
                                        : 'hover:bg-[#171a24] text-slate-200'
                                    }`}
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-bold truncate">{it.name}</span>
                                        <span className="text-[9.5px] uppercase font-bold px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                          {it.category}
                                        </span>
                                        {it.favoriteVariety && (
                                          <span className="text-[10px] text-amber-300 flex items-center gap-0.5">
                                            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                                            <span>{it.favoriteVariety}</span>
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 text-[10px]">
                                      <span className="px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800">
                                        {storesCount} {storesCount === 1 ? 'tienda' : 'tiendas'}
                                      </span>
                                      {pendingCount > 0 && (
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-bold">
                                          {pendingCount} 📌
                                        </span>
                                      )}
                                    </div>
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Section 2: Suggestions of other possible products when typing (e.g. "papel" -> Papel Higiénico, Servitoallas...) */}
                          {suggestedProductsForQuery.length > 0 && (
                            <div className="p-2.5 bg-amber-500/5 space-y-1.5">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1 px-1">
                                <Sparkles className="w-3 h-3 text-amber-400" />
                                <span>💡 Otras sugerencias de productos posibles para "{explorerQuery.trim()}":</span>
                              </div>
                              <div className="space-y-1">
                                {suggestedProductsForQuery.map((prod, pIdx) => (
                                  <button
                                    key={`${prod.name}-${pIdx}`}
                                    type="button"
                                    onClick={() => handleSelectPossibleProduct(prod)}
                                    className="w-full px-2.5 py-2 rounded-lg bg-[#171a24] hover:bg-[#e0a96d]/20 border border-slate-800 hover:border-[#e0a96d]/40 text-left flex items-center justify-between gap-2 transition-all cursor-pointer"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span className="text-xs font-bold text-amber-200">{prod.name}</span>
                                        <span className="text-[9.5px] uppercase font-bold px-1.5 py-0.2 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                          {prod.category}
                                        </span>
                                      </div>
                                      {prod.brandsHint && (
                                        <p className="text-[10px] text-slate-400 truncate mt-0.5">
                                          Marcas a verificar: {prod.brandsHint}
                                        </p>
                                      )}
                                    </div>
                                    <span className="text-[10px] font-bold text-[#e0a96d] shrink-0">
                                      Ver tiendas →
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>

                        {explorerQuery.trim() && (
                          <div className="p-2 bg-[#171a24] border-t border-slate-800">
                            <button
                              type="button"
                              onClick={handleSearchStoreSuggestions}
                              className="w-full py-1.5 px-3 rounded-lg bg-[#e0a96d]/15 hover:bg-[#e0a96d]/25 text-[#e0a96d] border border-[#e0a96d]/35 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                            >
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>
                                Buscar dónde venden "{explorerQuery.trim()}"
                                {explorerCategory !== 'All' ? ` (${explorerCategory})` : ''}
                              </span>
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      Categoría (filtra tus productos y sugerencias)
                    </label>
                    <select
                      value={explorerCategory}
                      onChange={(e) => handleExplorerCategoryChange(e.target.value)}
                      className="w-full bg-[#0b0c10] border border-[#e0a96d]/25 rounded-xl py-2.5 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] cursor-pointer"
                    >
                      <option value="All">Todas las categorías ({safeItemsList.length})</option>
                      {categories.filter(c => c !== 'All').map(cat => {
                        const count = safeItemsList.filter(i => i.category === cat).length;
                        return (
                          <option key={cat} value={cat}>
                            {cat} ({count})
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  <div className="sm:col-span-3 flex items-end">
                    <button
                      type="submit"
                      disabled={isLoadingSuggestions}
                      className="w-full btn-rose-gold py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md disabled:opacity-50"
                    >
                      {isLoadingSuggestions ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Buscando tiendas...</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="w-4 h-4" />
                          <span>Sugerir Tiendas y Equivalentes</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>

                {/* Inline Quick Suggestions when typing (shows BOTH matching registered products like "Máscara Facial LED..." AND other possible products) */}
                {explorerQuery.trim().length >= 2 && (searchableRegisteredItems.length > 0 || suggestedProductsForQuery.length > 0) && (
                  <div className="p-3 rounded-xl bg-[#0b0c10] border border-[#e0a96d]/25 space-y-2">
                    {activeQueryText && searchableRegisteredItems.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-emerald-300 flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                          <span>✓ Tus productos registrados que coinciden:</span>
                        </span>
                        {searchableRegisteredItems.slice(0, 6).map(regIt => {
                          const isCurrent = explorerTargetItem?.id === regIt.id;
                          return (
                            <button
                              key={regIt.id}
                              type="button"
                              onClick={() => handleOpenStoreExplorer(regIt)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer border flex items-center gap-1.5 ${
                                isCurrent
                                  ? 'bg-emerald-500 text-[#0b0c10] border-emerald-400'
                                  : 'bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-200 border-emerald-500/40'
                              }`}
                            >
                              <span>{regIt.name}</span>
                              <span className="text-[9.5px] opacity-80">({regIt.category})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {suggestedProductsForQuery.length > 0 && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-[#e0a96d] flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>💡 Otros productos sugeridos que podrían ser:</span>
                        </span>
                        {suggestedProductsForQuery.map((prod, idx) => {
                          const isCurrent = normalizeString(explorerQuery.trim()) === normalizeString(prod.name);
                          return (
                            <button
                              key={`${prod.name}-${idx}`}
                              type="button"
                              onClick={() => handleSelectPossibleProduct(prod)}
                              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer border flex items-center gap-1.5 ${
                                isCurrent
                                  ? 'bg-[#e0a96d] text-[#0b0c10] border-[#e0a96d] font-bold'
                                  : 'bg-[#171a24] hover:bg-slate-800 text-slate-200 border-slate-700 hover:border-[#e0a96d]/50'
                              }`}
                            >
                              <span>{prod.name}</span>
                              <span className="text-[9.5px] opacity-75">({prod.category})</span>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })()}

          {/* Results of Store & Equivalent Suggestions */}
          {storeSuggestionsResult && (
            <div className="space-y-4 pt-2 border-t border-slate-800/80">
              {/* If matched with an existing user item, show what the user already has registered */}
              {(() => {
                const activeMatch = explorerTargetItem
                  ? safeItemsList.find(i => i.id === explorerTargetItem.id)
                  : (explorerQuery.trim() ? findSimilarHouseholdItems(explorerQuery.trim(), safeItemsList, 1)?.[0]?.item : null);

                return (
                  <>
                    {activeMatch && (
                      <div className="p-3.5 rounded-xl bg-[#0b0c10] border border-emerald-500/30 space-y-2">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2">
                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                              ✓ Producto en tu comparador: {activeMatch.name}
                            </span>
                            {activeMatch.favoriteVariety && (
                              <span className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                <span>Favorito: {activeMatch.favoriteVariety}</span>
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {(activeMatch.stores || []).length} precio(s) ya registrado(s) • {(activeMatch.pendingStores || []).length} tienda(s) por verificar
                          </span>
                        </div>

                        {Array.isArray(activeMatch.stores) && activeMatch.stores.length > 0 && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            {activeMatch.stores.map((st, idx) => (
                              <div key={idx} className="text-[11px] bg-[#171a24] px-2.5 py-1 rounded-lg border border-slate-800 flex items-center gap-1.5">
                                <span className="font-bold text-slate-200">{st.storeName}</span>
                                {st.variety && <span className="text-amber-300">({st.variety})</span>}
                                <span className="text-[#e0a96d] font-bold">${safeNumber(st.price).toFixed(2)}</span>
                                <span className="text-[10px] text-slate-500">[{formatDisplayDate(st.updatedAt)}]</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Tip Banner + Bulk Add Pending Button */}
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-0.5">
                        <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>Sugerencias para "{storeSuggestionsResult.productTitle}"</span>
                        </div>
                        <p className="text-[11px] text-slate-300 leading-relaxed">
                          {storeSuggestionsResult.summaryTip}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          const suggestions = storeSuggestionsResult.suggestions || [];
                          suggestions.forEach(sg => {
                            const alreadyHasPrice = activeMatch && (activeMatch.stores || []).some(
                              s => s.storeName?.toLowerCase().trim() === sg.storeName?.toLowerCase().trim()
                            );
                            if (!alreadyHasPrice) {
                              handleAddPendingStore(
                                sg.storeName,
                                sg.suggestedVariety,
                                sg.reason,
                                activeMatch,
                                storeSuggestionsResult.productTitle,
                                storeSuggestionsResult.detectedCategory
                              );
                            }
                          });
                        }}
                        className="px-3 py-2 rounded-xl bg-[#0b0c10] hover:bg-slate-900 text-[#e0a96d] border border-[#e0a96d]/40 text-xs font-bold shrink-0 cursor-pointer transition-all flex items-center gap-1.5 self-start sm:self-center"
                      >
                        <ClipboardList className="w-3.5 h-3.5" />
                        <span>📌 Anotar todas las tiendas faltantes para ir a verificar</span>
                      </button>
                    </div>

                    {/* Grid of Suggested Stores & Equivalents */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                      {(storeSuggestionsResult.suggestions || []).map((sg, idx) => {
                        const existingPriceInStore = activeMatch && (activeMatch.stores || []).find(
                          s => s.storeName?.toLowerCase().trim() === sg.storeName?.toLowerCase().trim()
                        );
                        const isPendingInStore = activeMatch && (activeMatch.pendingStores || []).some(
                          ps => ps.storeName?.toLowerCase().trim() === sg.storeName?.toLowerCase().trim()
                        );

                        return (
                          <div
                            key={`${sg.storeName}-${idx}`}
                            className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-all ${
                              isPendingInStore
                                ? 'bg-[#0b0c10] border-emerald-500/40 shadow-md'
                                : existingPriceInStore
                                ? 'bg-[#0b0c10]/70 border-slate-800'
                                : 'bg-[#0b0c10] border-[#e0a96d]/20 hover:border-[#e0a96d]/50'
                            }`}
                          >
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-1.5">
                                  <Store className="w-4 h-4 text-[#e0a96d]" />
                                  <span className="font-bold text-slate-100 text-sm">{sg.storeName}</span>
                                </div>
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
                                  {sg.storeType || 'Tienda'}
                                </span>
                              </div>

                              <div className="p-2 rounded-lg bg-[#171a24] border border-slate-800/90 space-y-1">
                                <div className="text-[10px] font-bold text-amber-300 flex items-center gap-1">
                                  <Tag className="w-3 h-3 text-amber-400 shrink-0" />
                                  <span>Producto / Equivalente a buscar:</span>
                                </div>
                                <p className="text-xs font-semibold text-slate-100">
                                  {sg.suggestedVariety}
                                </p>
                                {sg.presentationTip && (
                                  <p className="text-[10px] text-slate-400">
                                    📦 {sg.presentationTip}
                                  </p>
                                )}
                              </div>

                              <p className="text-[11px] text-slate-300 leading-relaxed">
                                💡 {sg.reason}
                              </p>

                              {existingPriceInStore && (
                                <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-[11px] text-emerald-300">
                                  ✓ Ya registraste aquí: <strong>${safeNumber(existingPriceInStore.price).toFixed(2)}</strong>
                                  {existingPriceInStore.variety ? ` (${existingPriceInStore.variety})` : ''} el <strong>{formatDisplayDate(existingPriceInStore.updatedAt)}</strong>
                                </div>
                              )}
                            </div>

                            <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-1.5">
                              {isPendingInStore ? (
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>📌 En tu lista para verificar</span>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedVisitStore(sg.storeName);
                                      setIsExploringStores(false);
                                      setIsStoreVisitOpen(true);
                                    }}
                                    className="text-[11px] font-bold text-[#e0a96d] hover:underline cursor-pointer"
                                  >
                                    Ver lista de {sg.storeName} →
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleAddPendingStore(
                                    sg.storeName,
                                    sg.suggestedVariety,
                                    sg.reason,
                                    activeMatch,
                                    storeSuggestionsResult.productTitle,
                                    storeSuggestionsResult.detectedCategory
                                  )}
                                  className="w-full py-2 px-3 rounded-lg bg-[#171a24] hover:bg-[#e0a96d] text-[#e0a96d] hover:text-[#0b0c10] border border-[#e0a96d]/35 font-bold text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5"
                                >
                                  <ClipboardList className="w-3.5 h-3.5" />
                                  <span>📌 Anotar para ir a verificar en {sg.storeName}</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => handleOpenInStoreChecker({
                                  item: activeMatch,
                                  storeName: sg.storeName,
                                  variety: sg.suggestedVariety
                                })}
                                className="w-full py-1.5 px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 text-[11px] font-semibold transition-all cursor-pointer flex items-center justify-center gap-1"
                              >
                                <Scale className="w-3 h-3 text-amber-400" />
                                <span>Ya estoy en {sg.storeName} y veo el precio</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </>
                );
              })()}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* PANEL 2: MODO VISITA A TIENDA ("ELEGIR TIENDA Y LISTA POR BUSCAR")    */}
      {/* ("Un botón que me permita elegir una tienda y cuando vaya a ella      */}
      {/*  tener la lista de productos que debo buscar para agregar en el       */}
      {/*  comparador de precios")                                              */}
      {/* ===================================================================== */}
      {isStoreVisitOpen && (() => {
        // Compute all available stores (presets + any custom store used in stores or pendingStores)
        const allStoreNames = Array.from(new Set([
          ...storesPreset,
          ...safeItemsList.flatMap(it => [
            ...(it.stores || []).map(s => s.storeName),
            ...(it.pendingStores || []).map(ps => ps.storeName)
          ]).filter(Boolean)
        ]));

        const cleanSelectedStore = String(selectedVisitStore || 'Costco').trim();
        const normSelectedStore = cleanSelectedStore.toLowerCase();

        // Count items per store that are pending verification or need to buy
        const getStoreBadgeCount = (stName) => {
          const norm = String(stName || '').toLowerCase().trim();
          let pendingCount = 0;
          let missingOrNeedCount = 0;
          safeItemsList.forEach(it => {
            const isExplicitPending = (it.pendingStores || []).some(ps => ps.storeName?.toLowerCase().trim() === norm);
            const hasPriceHere = (it.stores || []).some(s => s.storeName?.toLowerCase().trim() === norm);
            const isDeferredOrRejected = it.repurchaseVerdict === 'buy_later' || it.repurchaseVerdict === 'no';
            if (isExplicitPending) pendingCount++;
            else if ((!isDeferredOrRejected && !hasPriceHere) || it.repurchaseVerdict === 'need_to_buy' || it.repurchaseVerdict === 'running_low') {
              missingOrNeedCount++;
            }
          });
          return { pendingCount, missingOrNeedCount };
        };

        // Filter products for the chosen store according to storeVisitFilter, category, and search query
        const storeChecklistItems = safeItemsList.filter(it => {
          if (storeVisitCategory !== 'All' && it.category !== storeVisitCategory) {
            return false;
          }
          if (storeVisitSearch.trim()) {
            const matches = matchesFlexibleSearch(storeVisitSearch, [
              it.name,
              it.notes,
              it.category,
              it.favoriteVariety,
              ...(it.subproducts || []),
              ...(it.stores || []).map(s => s.variety),
              ...(it.pendingStores || []).map(ps => ps.suggestedVariety)
            ]);
            if (!matches) return false;
          }

          const isExplicitPending = (it.pendingStores || []).some(
            ps => ps.storeName?.toLowerCase().trim() === normSelectedStore
          );
          const hasPriceHere = (it.stores || []).some(
            s => s.storeName?.toLowerCase().trim() === normSelectedStore
          );
          const isUrgentToBuy = it.repurchaseVerdict === 'need_to_buy' || it.repurchaseVerdict === 'running_low';
          const isDeferredOrRejected = it.repurchaseVerdict === 'buy_later' || it.repurchaseVerdict === 'no';

          if (storeVisitFilter === 'to_verify') {
            // Products explicitly marked to verify in this store + products missing price in this store (unless deferred/seasonal or rejected) + urgent to buy
            return isExplicitPending || (!isDeferredOrRejected && !hasPriceHere) || isUrgentToBuy;
          }
          if (storeVisitFilter === 'explicit_pending') {
            return isExplicitPending;
          }
          if (storeVisitFilter === 'to_buy') {
            return isUrgentToBuy;
          }
          if (storeVisitFilter === 'no_buy') {
            return it.repurchaseVerdict === 'no';
          }
          return true; // 'all'
        }).sort((a, b) => {
          // Sort explicit pending first, then need_to_buy / running_low, then missing price in store
          const aPend = (a.pendingStores || []).some(ps => ps.storeName?.toLowerCase().trim() === normSelectedStore) ? 1 : 0;
          const bPend = (b.pendingStores || []).some(ps => ps.storeName?.toLowerCase().trim() === normSelectedStore) ? 1 : 0;
          if (aPend !== bPend) return bPend - aPend;

          const aUrgent = (a.repurchaseVerdict === 'need_to_buy' || a.repurchaseVerdict === 'running_low') ? 1 : 0;
          const bUrgent = (b.repurchaseVerdict === 'need_to_buy' || b.repurchaseVerdict === 'running_low') ? 1 : 0;
          return bUrgent - aUrgent;
        });

        return (
          <div className="bg-[#171a24] border border-emerald-500/35 p-5 sm:p-6 rounded-2xl space-y-5 animate-fade-in shadow-2xl">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                  <Store className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-100 font-outfit flex items-center gap-2">
                    <span>Modo Visita a Tienda: Lista de Productos por Buscar y Cotizar</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    Elige la tienda donde estás (o a la que vas a ir) para ver qué productos buscar, verificar su precio y compararlo contra tus registros de otras tiendas.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-end sm:self-center">
                <button
                  type="button"
                  onClick={() => handleOpenInStoreChecker({ storeName: cleanSelectedStore })}
                  className="btn-rose-gold py-2 px-3.5 rounded-xl text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-md"
                >
                  <Scale className="w-3.5 h-3.5" />
                  <span>🏷️ Cotizar producto libre en {cleanSelectedStore}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setIsStoreVisitOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800 cursor-pointer"
                  title="Cerrar Modo Tienda"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Step 1: Store Selector Pills */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <span>1. Selecciona la tienda a visitar:</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-slate-400">¿Otra tienda?:</span>
                  <input
                    type="text"
                    list="stores-preset-list"
                    value={selectedVisitStore}
                    onChange={(e) => setSelectedVisitStore(e.target.value)}
                    placeholder="Escribe nombre de tienda..."
                    className="bg-[#0b0c10] border border-[#e0a96d]/30 rounded-lg py-1 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 flex-wrap">
                {allStoreNames.map(stName => {
                  const isSelected = stName.toLowerCase().trim() === normSelectedStore;
                  const { pendingCount } = getStoreBadgeCount(stName);
                  return (
                    <button
                      key={stName}
                      type="button"
                      onClick={() => setSelectedVisitStore(stName)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 border ${
                        isSelected
                          ? 'bg-emerald-500 text-[#0b0c10] border-emerald-400 shadow-lg shadow-emerald-500/20'
                          : 'bg-[#0b0c10] text-slate-300 hover:text-white border-slate-800 hover:border-emerald-500/40'
                      }`}
                    >
                      <Store className="w-3.5 h-3.5" />
                      <span>{stName}</span>
                      {pendingCount > 0 && (
                        <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-extrabold ${
                          isSelected ? 'bg-[#0b0c10] text-emerald-300' : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                        }`}>
                          {pendingCount} 📌
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Step 2: Filter Tabs + Quick Add to this Store's Search List */}
            <div className="p-3.5 rounded-xl bg-[#0b0c10] border border-slate-800 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setStoreVisitFilter('to_verify')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      storeVisitFilter === 'to_verify'
                        ? 'bg-[#e0a96d] text-[#0b0c10]'
                        : 'bg-[#171a24] text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    🕵️ Por Buscar / Verificar en {cleanSelectedStore}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoreVisitFilter('explicit_pending')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      storeVisitFilter === 'explicit_pending'
                        ? 'bg-[#e0a96d] text-[#0b0c10]'
                        : 'bg-[#171a24] text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    📌 Solo Anotados para {cleanSelectedStore}
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoreVisitFilter('to_buy')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      storeVisitFilter === 'to_buy'
                        ? 'bg-amber-500 text-[#0b0c10]'
                        : 'bg-[#171a24] text-amber-300 hover:bg-slate-800 border border-amber-500/30'
                    }`}
                  >
                    🛒 Urgentes por Comprar
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoreVisitFilter('no_buy')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      storeVisitFilter === 'no_buy'
                        ? 'bg-rose-500 text-white'
                        : 'bg-[#171a24] text-rose-300 hover:bg-rose-500/15 border border-rose-500/35'
                    }`}
                  >
                    🚫 No Comprar ({noBuyHouseholdCount})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStoreVisitFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                      storeVisitFilter === 'all'
                        ? 'bg-[#e0a96d] text-[#0b0c10]'
                        : 'bg-[#171a24] text-slate-300 hover:text-white border border-slate-800'
                    }`}
                  >
                    📋 Todos mis productos ({safeItemsList.length})
                  </button>
                </div>

                {/* Quick form to jot down a product to look for in this store */}
                <form onSubmit={handleAddQuickPendingToStore} className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    placeholder={`+ Anotar producto a buscar en ${cleanSelectedStore}...`}
                    value={quickPendingProductName}
                    onChange={(e) => setQuickPendingProductName(e.target.value)}
                    className="bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                  <input
                    type="text"
                    placeholder="Marca / equivalente (opcional)"
                    value={quickPendingVarietyName}
                    onChange={(e) => setQuickPendingVarietyName(e.target.value)}
                    className="bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-bold cursor-pointer shrink-0"
                  >
                    + Agregar a lista
                  </button>
                </form>
              </div>

              {/* Search & Category Filter within Store Checklist */}
              <div className="pt-2 border-t border-slate-800/80 flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder={`Filtrar productos dentro de la lista de ${cleanSelectedStore}...`}
                    value={storeVisitSearch}
                    onChange={(e) => setStoreVisitSearch(e.target.value)}
                    className="w-full bg-[#171a24] border border-slate-800 rounded-lg py-1.5 pl-8 pr-7 text-slate-100 text-xs focus:outline-none focus:border-emerald-400"
                  />
                  {storeVisitSearch && (
                    <button
                      type="button"
                      onClick={() => setStoreVisitSearch('')}
                      className="absolute right-2 top-1.5 text-slate-400 hover:text-slate-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <select
                  value={storeVisitCategory}
                  onChange={(e) => setStoreVisitCategory(e.target.value)}
                  className="bg-[#171a24] border border-slate-800 rounded-lg py-1.5 px-2.5 text-slate-200 text-xs focus:outline-none focus:border-emerald-400 cursor-pointer"
                >
                  <option value="All">Todas las categorías</option>
                  {categories.filter(c => c !== 'All').map(cat => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Compact Anti-Error Reminder inside Store Visit Mode */}
            {doNotBuyEntries.length > 0 && storeVisitFilter !== 'no_buy' && (
              <div className="p-3.5 rounded-xl bg-rose-950/25 border border-rose-500/40 space-y-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setShowStoreVisitDoNotBuyBanner(prev => !prev)}
                    className="text-xs font-extrabold text-rose-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Ban className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>🚫 Recordatorio para {cleanSelectedStore}: {doNotBuyEntries.length} {doNotBuyEntries.length === 1 ? 'producto/marca' : 'productos/marcas'} que NO debes comprar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowStoreVisitDoNotBuyBanner(prev => !prev)}
                    className="text-[10px] font-bold text-rose-300 hover:text-rose-100 cursor-pointer"
                  >
                    {showStoreVisitDoNotBuyBanner ? 'Ocultar ▲' : 'Ver lista ▼'}
                  </button>
                </div>
                {showStoreVisitDoNotBuyBanner && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {doNotBuyEntries.map(entry => {
                      const soldHere = (entry.stores || []).some(s => s.toLowerCase().trim() === normSelectedStore);
                      return (
                        <span
                          key={entry.id}
                          title={entry.reason || entry.sourceLabel}
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border inline-flex items-center gap-1 ${
                            soldHere
                              ? 'bg-rose-500/25 border-rose-400/70 text-rose-100'
                              : 'bg-[#0b0c10] border-rose-500/30 text-rose-200'
                          }`}
                        >
                          <span>🚫</span>
                          <span className="line-through decoration-rose-400/80">
                            {entry.variety ? `${entry.name} (${entry.variety})` : entry.name}
                          </span>
                          {entry.reason && (
                            <span className="text-[10px] font-normal text-rose-300/80 truncate max-w-[160px]">
                              • {entry.reason}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Products Checklist for the Selected Store */}
            {storeChecklistItems.length === 0 ? (
              <div className="p-8 text-center bg-[#0b0c10] rounded-xl border border-slate-800 space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-400 mx-auto" />
                <p className="text-sm font-bold text-slate-200">
                  No tienes productos pendientes en este filtro para {cleanSelectedStore}.
                </p>
                <p className="text-xs text-slate-400">
                  Puedes cambiar a la pestaña "Todos mis productos" o usar el botón "¿Dónde lo venden?" para anotar sugerencias a verificar.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {storeChecklistItems.map(item => {
                  const pendingEntry = (item.pendingStores || []).find(
                    ps => ps.storeName?.toLowerCase().trim() === normSelectedStore
                  );
                  const currentStorePrices = (item.stores || []).filter(
                    s => s.storeName?.toLowerCase().trim() === normSelectedStore
                  );
                  const otherStorePrices = (item.stores || []).filter(
                    s => s.storeName?.toLowerCase().trim() !== normSelectedStore
                  );
                  const cheapestOther = getCheapestStore(otherStorePrices);

                  return (
                    <div
                      key={item.id}
                      className={`p-4 rounded-xl border flex flex-col justify-between gap-3 transition-all ${
                        item.repurchaseVerdict === 'no'
                          ? 'bg-rose-950/25 border-rose-500/50 shadow-md'
                          : pendingEntry
                          ? 'bg-[#0b0c10] border-amber-500/40 shadow-md'
                          : 'bg-[#0b0c10]/80 border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] uppercase font-bold text-[#e0a96d] px-2 py-0.5 rounded bg-[#e0a96d]/10 border border-[#e0a96d]/20">
                                {item.category}
                              </span>
                              {pendingEntry && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40 flex items-center gap-1">
                                  <span>📌 Anotado para verificar en {cleanSelectedStore}</span>
                                </span>
                              )}
                              {currentStorePrices.length === 0 && !pendingEntry && (
                                <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                  Sin precio registrado en {cleanSelectedStore}
                                </span>
                              )}
                              {item.repurchaseVerdict === 'need_to_buy' && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                                  🛒 Necesito Comprar
                                </span>
                              )}
                              {item.repurchaseVerdict === 'running_low' && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40">
                                  ⚠️ Ya casi se acaba
                                </span>
                              )}
                              {item.repurchaseVerdict === 'buy_later' && (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
                                  🔄 Sí volvería a comprar (Más adelante / Temporada)
                                </span>
                              )}
                              {item.repurchaseVerdict === 'no' && (
                                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-500/50">
                                  🚫 NO VOLVER A COMPRAR
                                </span>
                              )}
                            </div>

                            <h4 className={`text-base font-bold font-outfit mt-1 ${
                              item.repurchaseVerdict === 'no' ? 'text-rose-200 line-through decoration-rose-400/80' : 'text-slate-100'
                            }`}>
                              {item.name}
                            </h4>

                            {item.repurchaseVerdict === 'no' && item.notes && (
                              <p className="text-[11px] text-rose-200/90 bg-rose-950/40 border border-rose-500/30 rounded-lg px-2.5 py-1.5 mt-1">
                                💬 Motivo: {item.notes}
                              </p>
                            )}

                            {item.favoriteVariety && (
                              <div className="text-[11px] text-amber-300 flex items-center gap-1 mt-0.5">
                                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                <span>Tu variedad favorita: <strong>{item.favoriteVariety}</strong></span>
                              </div>
                            )}
                          </div>

                          {pendingEntry && (
                            <button
                              type="button"
                              onClick={() => handleRemovePendingStore(item.id, cleanSelectedStore)}
                              className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                              title="Quitar de pendientes en esta tienda"
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </div>

                        {/* Specific note of what to look for in this store */}
                        {pendingEntry && (pendingEntry.suggestedVariety || pendingEntry.reason) && (
                          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 space-y-1">
                            {pendingEntry.suggestedVariety && (
                              <div className="text-xs font-bold text-amber-200 flex items-center gap-1.5">
                                <Search className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                                <span>Buscar en anaquel: {pendingEntry.suggestedVariety}</span>
                              </div>
                            )}
                            {pendingEntry.reason && (
                              <p className="text-[11px] text-slate-300">
                                💡 {pendingEntry.reason}
                              </p>
                            )}
                          </div>
                        )}

                        {/* Current price in THIS store if already registered previously */}
                        {currentStorePrices.length > 0 && (
                          <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/25 space-y-1">
                            <span className="text-[10px] font-bold uppercase text-emerald-300 block">
                              Último precio que registraste en {cleanSelectedStore}:
                            </span>
                            {currentStorePrices.map((cs, cIdx) => {
                              const u = safeNumber(cs.quantity, 1) > 0 ? safeNumber(cs.price, 0) / safeNumber(cs.quantity, 1) : 0;
                              return (
                                <div key={cIdx} className="flex items-center justify-between text-xs text-slate-200">
                                  <span>
                                    <strong>{cs.variety || 'Estándar'}</strong> ({cs.quantity} u) • <span className="text-[10px] text-emerald-300">📅 {formatDisplayDate(cs.updatedAt)}</span>
                                  </span>
                                  <span className="font-bold text-emerald-300">
                                    ${safeNumber(cs.price).toFixed(2)} (${u.toFixed(3)}/ud)
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        {/* Reference prices already registered in OTHER stores (with date!) */}
                        <div className="p-2.5 rounded-lg bg-[#171a24] border border-slate-800 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold uppercase text-slate-400">
                              📊 Tus precios registrados en otras tiendas (para comparar):
                            </span>
                            {cheapestOther && (
                              <span className="text-[10px] font-bold text-emerald-400">
                                Mejor: {cheapestOther.storeName} (${cheapestOther.unitPriceNum.toFixed(3)}/ud)
                              </span>
                            )}
                          </div>

                          {otherStorePrices.length === 0 ? (
                            <p className="text-[11px] text-slate-500 italic">
                              Aún no tienes precios registrados en otras tiendas para este producto.
                            </p>
                          ) : (
                            <div className="space-y-1">
                              {otherStorePrices.map((os, oIdx) => {
                                const p = safeNumber(os.price, 0);
                                const q = safeNumber(os.quantity, 1);
                                const u = q > 0 ? p / q : 0;
                                const isBest = cheapestOther && cheapestOther.storeName === os.storeName && (cheapestOther.variety || '') === (os.variety || '');
                                return (
                                  <div
                                    key={oIdx}
                                    className={`flex items-center justify-between text-[11px] px-2 py-1 rounded border ${
                                      isBest
                                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                        : 'bg-[#0b0c10]/60 border-slate-800/80 text-slate-300'
                                    }`}
                                  >
                                    <div className="truncate pr-2">
                                      <span className="font-bold">{os.storeName}</span>
                                      {os.variety && <span className="text-amber-300 font-medium"> • {os.variety}</span>}
                                      <span className="text-[10px] text-slate-400 ml-1.5">
                                        (📅 {formatDisplayDate(os.updatedAt)})
                                      </span>
                                    </div>
                                    <div className="shrink-0 text-right font-semibold">
                                      <span>${p.toFixed(2)}</span>
                                      <span className="text-[10px] text-slate-400"> / {q}u </span>
                                      <span className="text-[#e0a96d] font-bold">(${u.toFixed(3)}/u)</span>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Action button when in the store and seeing the price */}
                      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleOpenInStoreChecker({
                            item,
                            storeName: cleanSelectedStore,
                            variety: pendingEntry?.suggestedVariety || item.favoriteVariety || ''
                          })}
                          className="w-full btn-rose-gold py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-2 cursor-pointer shadow-md"
                        >
                          <Scale className="w-4 h-4" />
                          <span>🏷️ Vi el precio en {cleanSelectedStore} → Comparar y Agregar</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })()}

      {/* Add New Item Form */}
      {isAddingItem && (
        <form onSubmit={handleAddItem} className="bg-[#171a24] border border-[#e0a96d]/20 p-6 rounded-xl space-y-4 animate-fade-in shadow-xl">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <h3 className="text-lg font-bold text-slate-100 font-outfit flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#e0a96d]" />
              <span>Registrar Nuevo Insumo / Producto</span>
            </h3>
            <span className="text-[11px] text-slate-400">
              Captura manual o automática por foto
            </span>
          </div>

          {/* AI Vision Upload Card */}
          <div className="p-4 bg-[#0b0c10] border border-[#e0a96d]/25 rounded-xl flex flex-col sm:flex-row items-center gap-4">
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*"
              className="hidden"
              onChange={handlePhotoUpload}
            />

            {productImage ? (
              <div className="relative w-24 h-24 rounded-lg overflow-hidden border border-[#e0a96d]/40 shrink-0 group">
                <img src={productImage} alt="Producto" className="w-full h-full object-cover" />
                <button
                  type="button"
                  onClick={() => setProductImage('')}
                  className="absolute top-1 right-1 p-1 rounded-md bg-[#0b0c10]/80 text-rose-400 hover:text-rose-200 cursor-pointer"
                  title="Quitar foto"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={isAnalyzingImage}
                onClick={() => fileInputRef.current?.click()}
                className="w-full sm:w-auto px-4 py-3 bg-[#171a24] hover:bg-slate-800 border border-dashed border-[#e0a96d]/40 rounded-lg text-slate-300 text-xs font-bold flex items-center justify-center gap-2.5 cursor-pointer transition-all disabled:opacity-50"
              >
                {isAnalyzingImage ? (
                  <>
                    <Loader2 className="w-4 h-4 text-[#e0a96d] animate-spin" />
                    <span>Analizando etiqueta con IA...</span>
                  </>
                ) : (
                  <>
                    <Camera className="w-4 h-4 text-[#e0a96d]" />
                    <span>Tomar / Subir Foto y Autollenar con IA</span>
                  </>
                )}
              </button>
            )}

            <div className="flex-1 text-center sm:text-left">
              {isAnalyzingImage ? (
                <div className="space-y-1">
                  <p className="text-xs font-bold text-[#e0a96d] animate-pulse">
                    🤖 Gemini IA está leyendo la etiqueta...
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Detectando nombre, marca, categoría, ingredientes activos y estimaciones de tienda.
                  </p>
                </div>
              ) : productImage ? (
                <div className="space-y-1">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
                    ✓ Foto Analizada por Visión IA
                  </span>
                  <p className="text-[11px] text-slate-300 mt-1">
                    Puedes ajustar o confirmar los campos autollenados abajo antes de guardar.
                  </p>
                </div>
              ) : (
                <div className="space-y-0.5">
                  <p className="text-xs font-semibold text-slate-200">
                    ¿Tienes el producto en mano o una foto del empaque?
                  </p>
                  <p className="text-[10px] text-slate-400">
                    Sube una foto de cremas, skincare, despensa o farmacia para autollenar todos los campos en un segundo.
                  </p>
                </div>
              )}
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Nombre</label>
              <input
                type="text"
                placeholder="Ej. Crema Aclaradora Teatrical Concha Nácar"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                required
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Categoría</label>
              <select
                value={itemCategory}
                onChange={(e) => setItemCategory(e.target.value)}
                className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
              >
                {categories.filter(c => c !== 'All').map(cat => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-400 mb-1">Estado del Insumo / Compra</label>
              <select
                value={itemVerdict}
                onChange={(e) => setItemVerdict(e.target.value)}
                className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
              >
                <option value="yes">🏠 Ya tengo / En uso</option>
                <option value="running_low">⚠️ Ya casi se necesita</option>
                <option value="need_to_buy">🛒 Necesito Comprar</option>
                <option value="buy_later">🔄 Sí volvería a comprar (No tengo, pero aún no necesito / Temporada)</option>
                <option value="maybe">✨ Por probar / En la mira</option>
                <option value="no">✕ No volver a comprar</option>
              </select>
            </div>

            {itemName.trim().length >= 2 && (() => {
              const matches = findSimilarHouseholdItems(itemName.trim(), householdItems, 3, {
                preferredCategory: itemCategory
              });
              if (!matches || matches.length === 0) return null;

              return (
                <div className="col-span-full p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2.5 text-xs animate-fade-in shadow-inner">
                  <div className="flex items-center justify-between gap-2 flex-wrap border-b border-amber-500/20 pb-1.5">
                    <div className="flex items-center gap-1.5 text-amber-300 font-bold">
                      <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                      <span>Sugerencias existentes en tu comparador ({matches.length})</span>
                    </div>
                    <span className="text-[10px] text-amber-300/80 font-medium">
                      Priorizando categoría: <strong>{itemCategory}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                    {matches.map(({ item: matchedItem, matchType, matchedSubproduct, isSameCategory }, mIdx) => {
                      const suggestedSub = matchType === 'subproduct' 
                        ? (deriveVarietySuggestion(itemName.trim(), matchedItem.name) || matchedSubproduct)
                        : deriveVarietySuggestion(itemName.trim(), matchedItem.name);
                      const hasFavorite = matchedItem.favoriteVariety;
                      const matchedVarietyOpinion = matchedSubproduct ? matchedItem.varietyOpinions?.[matchedSubproduct] : null;

                      return (
                        <div
                          key={matchedItem.id || mIdx}
                          className={`bg-[#0b0c10]/90 p-2.5 rounded-xl border flex flex-col justify-between gap-2 ${
                            isSameCategory === false ? 'border-slate-800/80 opacity-85' : 'border-slate-800'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-100 text-xs">{matchedItem.name}</span>
                              <span className={`text-[9.5px] uppercase font-bold px-1.5 py-0.2 rounded border ${
                                isSameCategory === false
                                  ? 'bg-slate-900 text-slate-400 border-slate-700'
                                  : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              }`}>
                                {matchedItem.category}
                              </span>
                              {matchType === 'subproduct' && (
                                <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                  <Tag className="w-2.5 h-2.5 text-amber-400" />
                                  <span>Subproducto: "{matchedSubproduct}"</span>
                                </span>
                              )}
                            </div>

                            {hasFavorite && (
                              <div className="text-[10.5px] text-amber-400 font-medium flex items-center gap-1">
                                <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400 shrink-0" />
                                <span className="truncate">Fav: <strong>{hasFavorite}</strong></span>
                              </div>
                            )}

                            {matchedVarietyOpinion && (
                              <div className="text-[10px] text-slate-300 italic bg-slate-900/90 px-2 py-1 rounded border border-slate-800 truncate">
                                💬 "{matchedVarietyOpinion.opinion || 'Sin comentario'}"
                              </div>
                            )}

                            {Array.isArray(matchedItem.subproducts) && matchedItem.subproducts.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1">
                                <span className="text-[9.5px] text-slate-400 font-semibold">Variedades:</span>
                                {matchedItem.subproducts.slice(0, 4).map((sp, sIdx) => (
                                  <span key={sIdx} className={`text-[9.5px] px-1.5 py-0.1 rounded border ${
                                    sp === matchedItem.favoriteVariety 
                                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                                      : 'bg-[#e0a96d]/10 text-[#e0a96d] border-[#e0a96d]/20'
                                  }`}>
                                    {sp === matchedItem.favoriteVariety ? `⭐ ${sp}` : sp}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Compact single-row action buttons */}
                          <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-slate-800/60">
                            {suggestedSub && (
                              <button
                                type="button"
                                onClick={() => {
                                  const valid = (storePrices || [])
                                    .filter(s => s && s.storeName && s.price && s.quantity)
                                    .map(s => ({
                                      storeName: String(s.storeName).trim() || 'Tienda',
                                      variety: s.variety || suggestedSub,
                                      price: safeNumber(s.price, 0),
                                      quantity: safeNumber(s.quantity, 1),
                                      unitPrice: safeNumber(s.quantity, 1) > 0 ? safeNumber(s.price, 0) / safeNumber(s.quantity, 1) : 0
                                    }))
                                    .filter(s => s.price > 0 && s.quantity > 0);

                                  handleMergeAndCompareWithExisting(matchedItem, valid, itemNotes, suggestedSub);
                                }}
                                title={`Guardar "${suggestedSub}" como subproducto en "${matchedItem.name}"`}
                                className="btn-rose-gold text-[11px] font-bold py-1 px-2.5 rounded-lg flex items-center gap-1 cursor-pointer shadow-sm"
                              >
                                <Tag className="w-3 h-3 shrink-0" />
                                <span>Agregar como subproducto</span>
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                const valid = (storePrices || [])
                                  .filter(s => s && s.storeName && s.price && s.quantity)
                                  .map(s => ({
                                    storeName: String(s.storeName).trim() || 'Tienda',
                                    variety: s.variety || '',
                                    price: safeNumber(s.price, 0),
                                    quantity: safeNumber(s.quantity, 1),
                                    unitPrice: safeNumber(s.quantity, 1) > 0 ? safeNumber(s.price, 0) / safeNumber(s.quantity, 1) : 0
                                  }))
                                  .filter(s => s.price > 0 && s.quantity > 0);

                                handleMergeAndCompareWithExisting(matchedItem, valid, itemNotes);
                              }}
                              title={`Comparar en "${matchedItem.name}"`}
                              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-[11px] font-bold py-1 px-2.5 rounded-lg flex items-center gap-1 cursor-pointer"
                            >
                              <ArrowUpDown className="w-3 h-3 text-[#e0a96d] shrink-0" />
                              <span>Comparar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => handleOpenEdit(matchedItem)}
                              className="text-[11px] text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 px-2 py-1 rounded-lg font-medium transition-colors cursor-pointer border border-slate-800 ml-auto"
                            >
                              Ver Ficha
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })()}
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-semibold text-slate-400">Precios por Establecimiento y Subproducto (opcional al inicio)</label>
            {storePrices.map((sp, idx) => (
              <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#0b0c10] p-3 rounded-lg border border-slate-800">
                <div className="sm:col-span-4 flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400 font-semibold">Tienda</span>
                  <input
                    type="text"
                    list="stores-preset-list"
                    placeholder="Ej. Costco, Walmart..."
                    value={sp.storeName}
                    onChange={(e) => {
                      const updated = [...storePrices];
                      updated[idx].storeName = e.target.value;
                      setStorePrices(updated);
                    }}
                    className="bg-[#171a24] border border-[#e0a96d]/10 rounded py-1 px-2 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
                <div className="sm:col-span-3 flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400 font-semibold">Subproducto / Tipo (opcional)</span>
                  <input
                    type="text"
                    placeholder="Ej. Pavo San Rafael, FUD..."
                    value={sp.variety || ''}
                    onChange={(e) => {
                      const updated = [...storePrices];
                      updated[idx].variety = e.target.value;
                      setStorePrices(updated);
                    }}
                    className="bg-[#171a24] border border-[#e0a96d]/10 rounded py-1 px-2 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400 font-semibold">Precio Total ($)</span>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ej. 420"
                    value={sp.price}
                    onChange={(e) => {
                      const updated = [...storePrices];
                      updated[idx].price = e.target.value;
                      setStorePrices(updated);
                    }}
                    className="bg-[#171a24] border border-[#e0a96d]/10 rounded py-1 px-2 text-slate-100 text-xs focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2 flex flex-col gap-1">
                  <span className="text-[10px] text-slate-400 font-semibold">Cantidad (Uds/Kg/etc)</span>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 32"
                    value={sp.quantity}
                    onChange={(e) => {
                      const updated = [...storePrices];
                      updated[idx].quantity = e.target.value;
                      setStorePrices(updated);
                    }}
                    className="bg-[#171a24] border border-[#e0a96d]/10 rounded py-1 px-2 text-slate-100 text-xs focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-1 flex items-end justify-center pb-1">
                  {storePrices.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setStorePrices(storePrices.filter((_, i) => i !== idx))}
                      className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                      title="Eliminar fila"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setStorePrices([...storePrices, { storeName: "Costco", variety: '', price: '', quantity: '' }])}
              className="text-[10px] text-[#e0a96d] hover:text-[#f5d4af] font-bold flex items-center gap-1 cursor-pointer transition-colors"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Añadir otra tienda / variedad</span>
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1">Notas de Rendimiento / Observaciones</label>
            <input
              type="text"
              placeholder="Ej. Muy suave, el paquete de Sam's dura 3 meses."
              value={itemNotes}
              onChange={(e) => setItemNotes(e.target.value)}
              className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddingItem(false)}
              className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2.5 px-4 rounded-lg cursor-pointer transition-all"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn-rose-gold text-xs font-bold py-2.5 px-5 rounded-lg cursor-pointer transition-all"
            >
              Guardar Insumo
            </button>
          </div>
        </form>
      )}

      {/* Inline Anti-Error Reminder whenever user filters by Shopping List ("Por Comprar" / "Ya casi") */}
      {['need_to_buy', 'running_low', 'to_buy_all'].includes(categoryFilter) && doNotBuyEntries.length > 0 && (
        <div className="bg-rose-950/25 border border-rose-500/40 rounded-2xl p-4 space-y-2.5 animate-fade-in shadow-lg">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 border border-rose-500/35">
                <Ban className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold text-rose-200 font-outfit">
                  🚫 Recordatorio al hacer tu súper: {doNotBuyEntries.length} {doNotBuyEntries.length === 1 ? 'producto marcado' : 'productos/marcas marcados'} como NO COMPRAR
                </h4>
                <p className="text-[11px] text-rose-200/75">
                  Incluido automáticamente junto a tu lista de compras para evitar volver a comprarlos por olvido.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsShoppingListOpen(true);
                  setIsExploringStores(false);
                  setIsStoreVisitOpen(false);
                  setIsReceiptScannerOpen(false);
                  setIsAddingItem(false);
                }}
                className="px-2.5 py-1.5 rounded-lg bg-[#0b0c10] hover:bg-[#e0a96d]/15 text-[#e0a96d] border border-[#e0a96d]/35 text-[11px] font-bold cursor-pointer transition-colors"
              >
                🛒 Abrir Lista Completa y Copiar
              </button>
              <button
                type="button"
                onClick={() => setShowInlineDoNotBuyBanner(prev => !prev)}
                className="text-[11px] font-bold text-rose-300 hover:text-rose-100 cursor-pointer px-2 py-1"
              >
                {showInlineDoNotBuyBanner ? 'Ocultar ▲' : 'Mostrar ▼'}
              </button>
            </div>
          </div>

          {showInlineDoNotBuyBanner && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 pt-1">
              {doNotBuyEntries.map(entry => (
                <div
                  key={entry.id}
                  className="bg-[#0b0c10]/90 border border-rose-500/30 rounded-xl p-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-xs font-bold text-rose-200 line-through decoration-rose-400/80 block truncate">
                      🚫 {entry.variety ? `${entry.name} (${entry.variety})` : entry.name}
                    </span>
                    <span className="text-[10px] text-rose-300/75 block truncate">
                      {entry.reason || entry.sourceLabel}
                    </span>
                  </div>
                  <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 shrink-0">
                    {entry.sourceLabel}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Grid of items */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {filteredItems.length === 0 ? (
          <div className="col-span-full bg-[#171a24] p-12 text-center rounded-xl border border-slate-800">
            <HelpCircle className="w-10 h-10 text-slate-500 mx-auto mb-3" />
            <p className="text-slate-400 text-sm">No se encontraron insumos que coincidan con la búsqueda.</p>
          </div>
        ) : (
          filteredItems.map(item => {
            const itemVarieties = Array.from(new Set([
              ...(Array.isArray(item.subproducts) ? item.subproducts : []),
              ...(item.stores || []).map(s => s.variety?.trim()).filter(Boolean)
            ]));
            const currentVariety = selectedVarieties[item.id] || 'ALL';
            
            const visibleStores = (item.stores || []).filter(s => {
              if (!s || safeNumber(s.price, 0) <= 0 || safeNumber(s.quantity, 0) <= 0) return false;
              if (currentVariety === 'ALL') return true;
              return (s.variety || '').toLowerCase().trim() === currentVariety.toLowerCase().trim();
            });

            const cheapestOverall = getCheapestStore(item.stores);
            const cheapestForView = getCheapestStore(visibleStores);
            
            return (
              <div key={item.id} className="bg-[#171a24] border border-[#e0a96d]/15 p-5 rounded-xl flex flex-col justify-between shadow-lg relative group/card">
                <div>
                  <div className="flex justify-between items-start gap-4 mb-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] uppercase font-bold text-[#e0a96d] px-2.5 py-0.5 rounded bg-[#e0a96d]/10 border border-[#e0a96d]/10">
                          {item.category}
                        </span>
                        {itemVarieties.length > 0 && (
                          <span className="text-[10px] font-semibold text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-2 py-0.5 rounded flex items-center gap-1">
                            <Layers className="w-3 h-3 text-amber-400" />
                            <span>{itemVarieties.length} subproducto{itemVarieties.length > 1 ? 's' : ''}</span>
                          </span>
                        )}
                        {item.favoriteVariety && (
                          <span className="text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 rounded-full inline-flex items-center gap-1 shadow-sm">
                            <Star className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                            <span>Fav: {item.favoriteVariety}</span>
                          </span>
                        )}
                      </div>
                      <h4 className="text-base font-bold text-slate-100 font-outfit mt-1.5 truncate" title={item.name}>
                        {item.name}
                      </h4>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {/* Direct Dropdown Verdict Selector */}
                      <div className="relative">
                        <select
                          value={item.repurchaseVerdict || 'yes'}
                          onChange={(e) => handleSetVerdict(item.id, e.target.value)}
                          className={`text-[11px] font-bold py-1.5 pl-3 pr-7 rounded-full border transition-all cursor-pointer focus:outline-none appearance-none ${
                            item.repurchaseVerdict === 'need_to_buy' 
                              ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 hover:bg-amber-500/30' 
                              : item.repurchaseVerdict === 'running_low'
                              ? 'bg-orange-500/20 text-orange-300 border-orange-500/50 hover:bg-orange-500/30'
                              : item.repurchaseVerdict === 'buy_later'
                              ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/50 hover:bg-cyan-500/30'
                              : item.repurchaseVerdict === 'maybe'
                              ? 'bg-purple-500/20 text-purple-300 border-purple-500/50 hover:bg-purple-500/30'
                              : item.repurchaseVerdict === 'no'
                              ? 'bg-rose-500/15 text-rose-400 border-rose-500/40 hover:bg-rose-500/25'
                              : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/40 hover:bg-emerald-500/25'
                          }`}
                          title="Seleccionar estado de insumo / compra"
                        >
                          <option value="yes" className="bg-[#171a24] text-emerald-400">🏠 Ya tengo</option>
                          <option value="running_low" className="bg-[#171a24] text-orange-400">⚠️ Ya casi</option>
                          <option value="need_to_buy" className="bg-[#171a24] text-amber-300">🛒 Necesito Comprar</option>
                          <option value="buy_later" className="bg-[#171a24] text-cyan-300">🔄 Volvería a comprar (después)</option>
                          <option value="maybe" className="bg-[#171a24] text-purple-300">✨ Por probar</option>
                          <option value="no" className="bg-[#171a24] text-rose-400">✕ No Comprar</option>
                        </select>
                        <ChevronDown className="w-3 h-3 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
                      </div>

                      {/* Edit Item Button */}
                      <button
                        onClick={() => handleOpenEdit(item)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-[#e0a96d] hover:bg-[#e0a96d]/10 transition-all cursor-pointer"
                        title="Editar insumo y precios"
                        aria-label={`Editar ${item.name}`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {/* Delete item */}
                      <button
                        onClick={() => handleDeleteItem(item.id, item.name)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                        title="Eliminar insumo"
                        aria-label={`Eliminar ${item.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Subproduct / Variety Tabs (if more than 1 variety is recorded) */}
                  {itemVarieties.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap mt-2.5 pt-2 border-t border-slate-800/60">
                      <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider flex items-center gap-1 mr-1">
                        <Tag className="w-3 h-3 text-[#e0a96d]" />
                        <span>Tipo / Marca:</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedVarieties(prev => ({ ...prev, [item.id]: 'ALL' }))}
                        className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all cursor-pointer ${
                          currentVariety === 'ALL'
                            ? 'bg-[#e0a96d] text-[#0b0c10] shadow-sm'
                            : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700'
                        }`}
                      >
                        Todos ({item.stores.length})
                      </button>
                      {itemVarieties.map(v => {
                        const count = (item.stores || []).filter(s => (s.variety || '').toLowerCase().trim() === v.toLowerCase().trim()).length;
                        const isSelected = currentVariety.toLowerCase().trim() === v.toLowerCase().trim();
                        const isFav = (item.favoriteVariety || '').toLowerCase().trim() === v.toLowerCase().trim();
                        const op = item.varietyOpinions?.[v];
                        const r = op?.rating;

                        return (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setSelectedVarieties(prev => ({ ...prev, [item.id]: isSelected ? 'ALL' : v }))}
                            className={`px-2 py-0.5 rounded text-[10px] font-medium transition-all cursor-pointer flex items-center gap-1 ${
                              isSelected
                                ? 'bg-[#e0a96d] text-[#0b0c10] font-bold shadow-sm'
                                : 'bg-slate-800/80 text-slate-300 hover:text-white hover:bg-slate-700 border border-slate-700/60'
                            }`}
                          >
                            {isFav && (
                              <Star className={`w-3 h-3 ${isSelected ? 'fill-[#0b0c10] text-[#0b0c10]' : 'fill-amber-400 text-amber-400'}`} />
                            )}
                            <span>{v}</span>
                            {r === 'liked' && !isFav && <span>👍</span>}
                            {r === 'disliked' && <span>👎</span>}
                            {r === 'neutral' && <span>😐</span>}
                            <span className={`text-[9px] px-1 rounded ${isSelected ? 'bg-black/20 text-[#0b0c10]' : 'bg-slate-900 text-slate-400'}`}>
                              {count}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Global Favorite Spotlight when looking at all varieties */}
                  {currentVariety === 'ALL' && item.favoriteVariety && (
                    <div className="mt-2.5 p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-2.5">
                      <div className="p-1 rounded-lg bg-amber-500/20 text-amber-400 shrink-0 mt-0.5">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-amber-300">
                            ⭐ Subproducto Favorito: <strong>{item.favoriteVariety}</strong>
                          </span>
                          {item.varietyOpinions?.[item.favoriteVariety]?.rating && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-200 border border-amber-500/30">
                              {item.varietyOpinions[item.favoriteVariety].rating === 'liked' ? '👍 Me gustó' : '⭐ El mejor'}
                            </span>
                          )}
                        </div>
                        {item.varietyOpinions?.[item.favoriteVariety]?.opinion ? (
                          <p className="text-[11px] text-slate-300 italic mt-1 leading-relaxed">
                            "{item.varietyOpinions[item.favoriteVariety].opinion}"
                          </p>
                        ) : (
                          <p className="text-[10px] text-slate-400 italic mt-0.5">
                            Selecciona la pestaña "{item.favoriteVariety}" para anotar tu opinión o comentario.
                          </p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Interactive Subproduct Opinion Panel when a specific variety is selected */}
                  {currentVariety !== 'ALL' && (
                    <div className="mt-2.5 p-3 rounded-xl bg-[#0b0c10] border border-[#e0a96d]/20 space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-[#e0a96d]" />
                          <span className="text-xs font-bold text-slate-200">
                            Opinión de "{currentVariety}":
                          </span>
                        </div>

                        {/* Favorite Toggle Button */}
                        <button
                          type="button"
                          onClick={() => handleToggleFavoriteVariety(item.id, currentVariety)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition-all cursor-pointer ${
                            (item.favoriteVariety || '').toLowerCase().trim() === currentVariety.toLowerCase().trim()
                              ? 'bg-amber-500 text-slate-950 shadow-sm shadow-amber-500/20'
                              : 'bg-slate-800 text-slate-300 hover:text-amber-300 hover:bg-slate-700 border border-slate-700'
                          }`}
                          title={(item.favoriteVariety || '').toLowerCase().trim() === currentVariety.toLowerCase().trim() ? 'Quitar marca de favorito' : 'Marcar este subproducto como tu favorito'}
                        >
                          <Star className={`w-3.5 h-3.5 ${(item.favoriteVariety || '').toLowerCase().trim() === currentVariety.toLowerCase().trim() ? 'fill-slate-950 text-slate-950' : 'text-amber-400'}`} />
                          <span>{(item.favoriteVariety || '').toLowerCase().trim() === currentVariety.toLowerCase().trim() ? '⭐ Es tu favorito' : 'Marcar como favorito'}</span>
                        </button>
                      </div>

                      {/* Quick Reaction Buttons */}
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] text-slate-400 font-semibold">¿Qué tal te pareció?</span>
                        <button
                          type="button"
                          onClick={() => handleSetVarietyRating(item.id, currentVariety, 'liked')}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                            item.varietyOpinions?.[currentVariety]?.rating === 'liked'
                              ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                              : 'text-slate-400 hover:text-slate-200 bg-slate-800/80 border border-slate-700/60'
                          }`}
                        >
                          <span>👍 Me gustó</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetVarietyRating(item.id, currentVariety, 'neutral')}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                            item.varietyOpinions?.[currentVariety]?.rating === 'neutral'
                              ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                              : 'text-slate-400 hover:text-slate-200 bg-slate-800/80 border border-slate-700/60'
                          }`}
                        >
                          <span>😐 Regular</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSetVarietyRating(item.id, currentVariety, 'disliked')}
                          className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                            item.varietyOpinions?.[currentVariety]?.rating === 'disliked'
                              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                              : 'text-slate-400 hover:text-slate-200 bg-slate-800/80 border border-slate-700/60'
                          }`}
                        >
                          <span>👎 No me gustó</span>
                        </button>
                      </div>

                      {/* Text Opinion Input */}
                      <div className="pt-0.5">
                        <input
                          type="text"
                          defaultValue={item.varietyOpinions?.[currentVariety]?.opinion || ''}
                          key={`${item.id}-${currentVariety}`}
                          onBlur={(e) => handleUpdateVarietyOpinion(item.id, currentVariety, e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleUpdateVarietyOpinion(item.id, currentVariety, e.currentTarget.value);
                            }
                          }}
                          placeholder={`Ej. "Es mi favorito hasta ahorita aunque el otro no está mal", "Aroma rico, no reseca"...`}
                          className="w-full bg-[#171a24] border border-[#e0a96d]/20 rounded-lg py-1.5 px-3 text-slate-200 text-xs focus:outline-none focus:border-[#e0a96d] transition-colors placeholder:text-slate-500"
                        />
                        <p className="text-[9px] text-slate-500 mt-0.5">
                          Se guarda automáticamente al escribir o presionar Enter.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Stores pricing lists */}
                  <div className="space-y-2 mt-3">
                    {visibleStores.length === 0 ? (
                      <div className="bg-[#0b0c10]/40 border border-slate-800/80 rounded-lg p-3 text-center">
                        <p className="text-xs text-slate-400 italic">No hay precios registrados para esta selección.</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">Usa "Agregar Precio o Subproducto" para registrar costos.</p>
                      </div>
                    ) : (
                      visibleStores.map((store, sIdx) => {
                        const p = safeNumber(store.price, 0);
                        const q = safeNumber(store.quantity, 1);
                        const u = typeof store.unitPrice === 'number' && !isNaN(store.unitPrice)
                          ? store.unitPrice
                          : (q > 0 ? p / q : 0);
                        const isCheapest = cheapestForView && cheapestForView.storeName === store.storeName && (cheapestForView.variety || '') === (store.variety || '');
                        const isPreferred = item.preferredStore === store.storeName;
                        const isFavoriteVariety = item.favoriteVariety && (item.favoriteVariety || '').toLowerCase().trim() === (store.variety || '').toLowerCase().trim();
                        
                        return (
                          <div 
                            key={store.storeName ? `${store.storeName}-${store.variety || ''}-${sIdx}` : sIdx}
                            className={`p-2.5 rounded-lg flex items-center justify-between border text-xs transition-colors ${
                              isPreferred 
                                  ? 'bg-[#0b0c10] border-[#e0a96d]/40 shadow-inner' 
                                  : 'bg-[#0b0c10]/50 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-wrap">
                              {/* Star icon for manual preference */}
                              <button
                                onClick={() => handleSetPreferred(item.id, store.storeName)}
                                className={`p-1 rounded hover:bg-slate-800 transition-colors cursor-pointer ${
                                  isPreferred ? 'text-[#e0a96d]' : 'text-slate-600 hover:text-slate-400'
                                }`}
                                title="Marcar como tienda preferida"
                                aria-label={`Marcar ${store.storeName} como favorito`}
                              >
                                <Star className={`w-3.5 h-3.5 ${isPreferred ? 'fill-[#e0a96d]' : ''}`} />
                              </button>
                              <span className="font-semibold text-slate-300 truncate">{store.storeName}</span>
                              {store.variety && (
                                <span className={`text-[10px] font-medium border px-1.5 py-0.5 rounded inline-flex items-center gap-1 shrink-0 ${
                                  isFavoriteVariety
                                    ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 font-bold'
                                    : 'bg-amber-500/10 text-amber-300/90 border-amber-500/25'
                                }`}>
                                  <Tag className="w-2.5 h-2.5 text-amber-400" />
                                  <span>{store.variety}</span>
                                  {isFavoriteVariety && (
                                    <span className="text-[9px] text-amber-400 font-extrabold">⭐ Fav</span>
                                  )}
                                </span>
                              )}
                              {store.updatedAt && (
                                <span className="text-[9.5px] text-slate-500 flex items-center gap-0.5 shrink-0" title={`Último registro: ${store.updatedAt}`}>
                                  <Calendar className="w-2.5 h-2.5 text-slate-500" />
                                  <span>{formatDisplayDate(store.updatedAt)}</span>
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-3 shrink-0 text-right">
                              <div>
                                <span className="text-slate-200 font-bold">${p.toFixed(2)}</span>
                                <span className="text-slate-500 text-[10px] block">({q} Uds)</span>
                              </div>
                              <div className="w-20 pl-2 border-l border-slate-800">
                                <span className="text-[#e0a96d] font-bold block">${u.toFixed(3)}</span>
                                <span className="text-slate-500 text-[9px] block">por ud</span>
                              </div>
                              
                              {/* Badges */}
                              <div className="flex flex-col gap-0.5 items-end justify-center w-20">
                                {isCheapest && (
                                  <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 text-[8px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5">
                                    <Award className="w-2.5 h-2.5 shrink-0" />
                                    <span>Más Barato</span>
                                  </span>
                                )}
                                {isPreferred && (
                                  <span className="bg-[#e0a96d]/10 text-[#e0a96d] border border-[#e0a96d]/30 text-[8px] font-bold px-1.5 py-0.5 rounded">
                                    Favorito
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-1">
                                <button
                                  onClick={() => handleOpenEdit(item)}
                                  className="text-slate-500 hover:text-[#e0a96d] p-1 cursor-pointer transition-colors"
                                  title="Modificar precio o tienda"
                                  aria-label={`Editar ${store.storeName}`}
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>

                                <button
                                  onClick={() => removeStoreFromItem(item.id, store.storeName, store.variety)}
                                  className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer transition-colors"
                                  title="Remover este precio"
                                  aria-label={`Remover precio de ${store.storeName}`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {/* Pending Stores to Verify Section on Card */}
                  {Array.isArray(item.pendingStores) && item.pendingStores.length > 0 && (
                    <div className="mt-3 p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/25 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-bold uppercase text-amber-300 flex items-center gap-1">
                          <ClipboardList className="w-3 h-3 text-amber-400" />
                          <span>📌 Tiendas pendientes por ir a verificar precio ({item.pendingStores.length}):</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {item.pendingStores.map((ps, pIdx) => (
                          <div
                            key={`${ps.storeName}-${pIdx}`}
                            className="bg-[#0b0c10] border border-amber-500/30 rounded-lg px-2 py-1 text-[11px] flex items-center gap-1.5"
                          >
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedVisitStore(ps.storeName);
                                setIsStoreVisitOpen(true);
                                window.scrollTo({ top: 0, behavior: 'smooth' });
                              }}
                              className="font-bold text-amber-300 hover:underline cursor-pointer flex items-center gap-1"
                              title={`Ver lista de búsqueda de ${ps.storeName}`}
                            >
                              <Store className="w-3 h-3 text-amber-400" />
                              <span>{ps.storeName}</span>
                            </button>
                            {ps.suggestedVariety && (
                              <span className="text-slate-300 text-[10px] truncate max-w-[160px]" title={ps.suggestedVariety}>
                                ({ps.suggestedVariety})
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => handleOpenInStoreChecker({
                                item,
                                storeName: ps.storeName,
                                variety: ps.suggestedVariety || item.favoriteVariety || ''
                              })}
                              className="px-1.5 py-0.2 rounded bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[9.5px] font-bold cursor-pointer"
                              title={`Registrar y comparar el precio visto en ${ps.storeName}`}
                            >
                              🏷️ Ya vi precio
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemovePendingStore(item.id, ps.storeName)}
                              className="text-slate-500 hover:text-rose-400 cursor-pointer"
                              title="Quitar de pendientes"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Analysis note under preferred store / variety view */}
                  {(() => {
                    if (currentVariety !== 'ALL' && cheapestForView) {
                      return (
                        <div className="mt-3 bg-emerald-500/5 border border-emerald-500/15 p-2 rounded text-[10px] text-emerald-300/90 leading-relaxed">
                          🏷️ <strong>Mejor opción para "{currentVariety}":</strong> {cheapestForView.storeName} a <strong>${cheapestForView.unitPriceNum?.toFixed(3)}</strong> por unidad.
                        </div>
                      );
                    }
                    if (!cheapestOverall || !item.preferredStore || item.preferredStore === cheapestOverall.storeName) return null;
                    const prefStore = (Array.isArray(item.stores) ? item.stores : []).find(s => s && s.storeName === item.preferredStore);
                    if (!prefStore) return null;
                    const prefPrice = safeNumber(prefStore.price, 0);
                    const prefQty = safeNumber(prefStore.quantity, 1);
                    const prefUnit = typeof prefStore.unitPrice === 'number' && !isNaN(prefStore.unitPrice)
                      ? prefStore.unitPrice
                      : (prefQty > 0 ? prefPrice / prefQty : 0);
                    if (prefUnit <= 0 || !cheapestOverall.unitPriceNum) return null;
                    const diff = prefUnit - cheapestOverall.unitPriceNum;
                    if (diff <= 0.0001) return null;

                    return (
                      <div className="mt-3 bg-amber-500/5 border border-amber-500/10 p-2 rounded text-[10px] text-amber-300/80 leading-relaxed">
                        💡 <strong>Análisis Global:</strong> El preferido ({item.preferredStore}) cuesta <strong>${diff.toFixed(3)}</strong> más por unidad que el más barato ({cheapestOverall.storeName}{cheapestOverall.variety ? ` - ${cheapestOverall.variety}` : ''}).
                      </div>
                    );
                  })()}

                  {/* Notes panel */}
                  <div className="mt-3">
                    <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Notas de rendimiento</label>
                    <input
                      type="text"
                      value={item.notes || ''}
                      onChange={(e) => handleUpdateNotes(item.id, e.target.value)}
                      placeholder="Observaciones de rendimiento..."
                      className="w-full bg-[#0b0c10] border border-[#e0a96d]/10 rounded-lg py-1.5 px-3 text-slate-300 text-xs focus:outline-none focus:border-[#e0a96d]/30 mt-1 transition-colors"
                    />
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => handleOpenAddStore(item, currentVariety !== 'ALL' ? currentVariety : '')}
                      className="text-xs text-[#e0a96d] hover:text-[#f5d4af] font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Agregar Precio / Subproducto</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        handleOpenStoreExplorer(item);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      }}
                      className="text-xs text-emerald-300 hover:text-emerald-200 font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                      title="Buscar sugerencias de tiendas o equivalentes para ir a verificar"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      <span>¿Dónde más buscarlo?</span>
                    </button>
                  </div>

                  <button
                    onClick={() => handleOpenEdit(item)}
                    className="text-xs text-slate-300 hover:text-slate-100 font-semibold flex items-center gap-1.5 cursor-pointer transition-colors px-2.5 py-1.5 rounded-lg bg-[#0b0c10] border border-[#e0a96d]/20 hover:border-[#e0a96d]/50"
                  >
                    <Pencil className="w-3.5 h-3.5 text-[#e0a96d]" />
                    <span>Editar Ficha</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Full Edit Item Modal Dialog */}
      {editingItem && createPortal(
        <div className="fixed inset-0 bg-[#0b0c10]/85 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <form onSubmit={handleSaveEdit} className="bg-[#171a24] border border-[#e0a96d]/25 rounded-2xl p-6 max-w-2xl w-full shadow-2xl animate-modal-pop my-auto max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-800/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#e0a96d]/15 flex items-center justify-center text-[#e0a96d] border border-[#e0a96d]/30">
                  <Pencil className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100 font-outfit">Editar Insumo / Producto</h3>
                  <p className="text-[11px] text-slate-400">Modifica detalles, subproductos, tiendas y precios registrados</p>
                </div>
              </div>
              <button 
                type="button"
                onClick={() => setEditingItem(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1 py-1 custom-scrollbar">
              {/* Name and Category */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Nombre del Insumo Principal *</label>
                  <input
                    type="text"
                    value={editingItem.name}
                    onChange={(e) => setEditingItem({ ...editingItem, name: e.target.value })}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                    required
                  />
                  <p className="text-[10px] text-slate-500 mt-1">Usa nombres genéricos como "Jamón", "Papel Higiénico", "Crema Facial".</p>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Categoría</label>
                  <select
                    value={editingItem.category}
                    onChange={(e) => setEditingItem({ ...editingItem, category: e.target.value })}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] cursor-pointer"
                  >
                    {categories.filter(c => c !== 'All' && c !== 'need_to_buy').map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Purchase Verdict */}
              <div>
                <label className="block text-xs font-semibold text-slate-400 mb-1">Estado del Insumo / Compra</label>
                <select
                  value={editingItem.repurchaseVerdict || 'yes'}
                  onChange={(e) => setEditingItem({ ...editingItem, repurchaseVerdict: e.target.value })}
                  className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] cursor-pointer"
                >
                  <option value="yes">🏠 Ya tengo / En uso</option>
                  <option value="running_low">⚠️ Ya casi se necesita</option>
                  <option value="need_to_buy">🛒 Necesito Comprar</option>
                  <option value="buy_later">🔄 Sí volvería a comprar (No tengo, pero aún no necesito / Temporada)</option>
                  <option value="maybe">✨ Por probar / En la mira</option>
                  <option value="no">✕ No volver a comprar</option>
                </select>
              </div>

              {/* Favorite Variety Selector & Opinions Management */}
              {(() => {
                const editingVarieties = Array.from(new Set(
                  (editingItem.stores || []).map(s => String(s.variety || '').trim()).filter(Boolean)
                ));
                if (editingVarieties.length === 0) return null;

                return (
                  <div className="space-y-3 pt-3 border-t border-slate-800">
                    <div>
                      <label className="block text-xs font-bold text-slate-200 flex items-center gap-1.5">
                        <Star className="w-4 h-4 text-amber-400 fill-amber-400" />
                        <span>Subproducto Favorito y Calificaciones</span>
                      </label>
                      <span className="text-[10px] text-slate-400">
                        Elige tu variedad favorita y anota tus opiniones o comentarios personales
                      </span>
                    </div>

                    {/* Select top favorite variety */}
                    <div className="bg-[#0b0c10] p-3 rounded-xl border border-amber-500/20 space-y-1.5">
                      <label className="block text-[11px] font-semibold text-amber-300">
                        ⭐ ¿Cuál es tu variedad / subproducto favorito de este producto?
                      </label>
                      <select
                        value={editingItem.favoriteVariety || ''}
                        onChange={(e) => {
                          const chosen = e.target.value;
                          const currentOps = { ...(editingItem.varietyOpinions || {}) };
                          Object.keys(currentOps).forEach(k => {
                            if (currentOps[k]) currentOps[k] = { ...currentOps[k], isFavorite: false };
                          });
                          if (chosen) {
                            currentOps[chosen] = {
                              ...(currentOps[chosen] || { opinion: '', rating: 'favorite' }),
                              rating: currentOps[chosen]?.rating === 'disliked' ? 'favorite' : (currentOps[chosen]?.rating || 'favorite'),
                              isFavorite: true
                            };
                          }
                          setEditingItem({
                            ...editingItem,
                            favoriteVariety: chosen,
                            varietyOpinions: currentOps
                          });
                        }}
                        className="w-full bg-[#171a24] border border-[#e0a96d]/20 rounded-lg py-1.5 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] cursor-pointer"
                      >
                        <option value="">(Ninguno seleccionado como favorito aún)</option>
                        {editingVarieties.map(v => (
                          <option key={v} value={v}>⭐ {v}</option>
                        ))}
                      </select>
                    </div>

                    {/* Individual opinions & ratings per variety */}
                    <div className="space-y-2">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                        Opiniones y comentarios por tipo o marca:
                      </span>
                      {editingVarieties.map(v => {
                        const opObj = editingItem.varietyOpinions?.[v] || { opinion: '', rating: 'liked', isFavorite: false };
                        const isFav = (editingItem.favoriteVariety || '') === v || opObj.isFavorite;

                        return (
                          <div key={v} className="bg-[#0b0c10] p-2.5 rounded-xl border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <Tag className="w-3.5 h-3.5 text-[#e0a96d]" />
                                <span className="font-bold text-slate-200 text-xs">{v}</span>
                                {isFav && (
                                  <span className="text-[9px] bg-amber-500/20 text-amber-300 border border-amber-500/30 px-1.5 py-0.2 rounded font-bold flex items-center gap-0.5">
                                    <Star className="w-2.5 h-2.5 fill-amber-400" />
                                    <span>Favorito</span>
                                  </span>
                                )}
                              </div>

                              {/* Rating buttons */}
                              <div className="flex items-center gap-1">
                                {['liked', 'neutral', 'disliked'].map(r => (
                                  <button
                                    key={r}
                                    type="button"
                                    onClick={() => {
                                      const currentOps = { ...(editingItem.varietyOpinions || {}) };
                                      currentOps[v] = {
                                        ...(currentOps[v] || { opinion: '', isFavorite: isFav }),
                                        rating: r
                                      };
                                      setEditingItem({ ...editingItem, varietyOpinions: currentOps });
                                    }}
                                    className={`px-2 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                                      opObj.rating === r
                                        ? (r === 'liked' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' : r === 'disliked' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40' : 'bg-blue-500/20 text-blue-300 border border-blue-500/40')
                                        : 'text-slate-400 hover:text-slate-200 bg-slate-800/60'
                                    }`}
                                  >
                                    {r === 'liked' ? '👍 Me gustó' : r === 'disliked' ? '👎 No me gustó' : '😐 Regular'}
                                  </button>
                                ))}
                              </div>
                            </div>

                            <div>
                              <input
                                type="text"
                                value={opObj.opinion || ''}
                                onChange={(e) => {
                                  const currentOps = { ...(editingItem.varietyOpinions || {}) };
                                  currentOps[v] = {
                                    ...(currentOps[v] || { rating: 'liked', isFavorite: isFav }),
                                    opinion: e.target.value
                                  };
                                  setEditingItem({ ...editingItem, varietyOpinions: currentOps });
                                }}
                                placeholder={`Opinión de "${v}" (ej. Es mi favorito hasta ahorita aunque el otro no está mal...)`}
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {/* Stores and Subproducts Management */}
              <div className="space-y-2.5 pt-2 border-t border-slate-800">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-bold text-slate-200">Tiendas, Subproductos y Precios</label>
                    <span className="text-[10px] text-slate-400">Puedes registrar diferentes marcas o tipos dentro de este mismo producto</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingItem({
                        ...editingItem,
                        stores: [...(editingItem.stores || []), { storeName: '', variety: '', price: '', quantity: '' }]
                      });
                    }}
                    className="text-xs text-[#e0a96d] hover:text-[#f5d4af] font-bold flex items-center gap-1 cursor-pointer bg-[#e0a96d]/10 hover:bg-[#e0a96d]/20 border border-[#e0a96d]/30 px-2.5 py-1 rounded-lg transition-all"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Añadir Tienda / Subproducto</span>
                  </button>
                </div>

                {(!editingItem.stores || editingItem.stores.length === 0) ? (
                  <div className="p-4 bg-[#0b0c10] border border-dashed border-slate-800 rounded-xl text-center">
                    <p className="text-xs text-slate-400">No hay tiendas o precios registrados.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItem({
                          ...editingItem,
                          stores: [{ storeName: 'Costco', variety: '', price: '', quantity: '' }]
                        });
                      }}
                      className="mt-2 text-xs text-[#e0a96d] font-semibold underline cursor-pointer"
                    >
                      + Agregar primer precio
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                    {editingItem.stores.map((st, idx) => {
                      const p = safeNumber(st.price, 0);
                      const q = safeNumber(st.quantity, 0);
                      const u = q > 0 && p > 0 ? p / q : 0;
                      const isPref = editingItem.preferredStore === st.storeName && st.storeName;

                      return (
                        <div key={idx} className="bg-[#0b0c10] border border-slate-800 hover:border-slate-700 p-3 rounded-xl space-y-2 transition-colors">
                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                            {/* Store Name Input with Datalist */}
                            <div className="sm:col-span-4">
                              <label className="block text-[10px] text-slate-400 font-medium mb-0.5">Tienda</label>
                              <input
                                type="text"
                                list="stores-preset-list"
                                placeholder="Ej. Costco, Walmart..."
                                value={st.storeName}
                                onChange={(e) => {
                                  const updated = [...editingItem.stores];
                                  updated[idx].storeName = e.target.value;
                                  setEditingItem({ ...editingItem, stores: updated });
                                }}
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                              />
                            </div>

                            {/* Subproduct / Variety */}
                            <div className="sm:col-span-3">
                              <label className="block text-[10px] text-slate-400 font-medium mb-0.5">Subproducto / Tipo (Opcional)</label>
                              <input
                                type="text"
                                placeholder="Ej. Pavo San Rafael, FUD..."
                                value={st.variety || ''}
                                onChange={(e) => {
                                  const updated = [...editingItem.stores];
                                  updated[idx].variety = e.target.value;
                                  setEditingItem({ ...editingItem, stores: updated });
                                }}
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                              />
                            </div>

                            {/* Total Price */}
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] text-slate-400 font-medium mb-0.5">Precio ($)</label>
                              <input
                                type="number"
                                step="0.01"
                                placeholder="0.00"
                                value={st.price}
                                onChange={(e) => {
                                  const updated = [...editingItem.stores];
                                  updated[idx].price = e.target.value;
                                  setEditingItem({ ...editingItem, stores: updated });
                                }}
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                              />
                            </div>

                            {/* Quantity */}
                            <div className="sm:col-span-2">
                              <label className="block text-[10px] text-slate-400 font-medium mb-0.5">Cant.</label>
                              <input
                                type="number"
                                step="0.1"
                                placeholder="1"
                                value={st.quantity}
                                onChange={(e) => {
                                  const updated = [...editingItem.stores];
                                  updated[idx].quantity = e.target.value;
                                  setEditingItem({ ...editingItem, stores: updated });
                                }}
                                className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                              />
                            </div>

                            {/* Actions (Delete) */}
                            <div className="sm:col-span-1 flex items-end justify-center pt-2 sm:pt-4">
                              <button
                                type="button"
                                onClick={() => {
                                  const updated = editingItem.stores.filter((_, i) => i !== idx);
                                  let newPref = editingItem.preferredStore;
                                  if (newPref === st.storeName) {
                                    newPref = updated[0]?.storeName || '';
                                  }
                                  setEditingItem({ ...editingItem, stores: updated, preferredStore: newPref });
                                }}
                                className="p-1.5 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors"
                                title="Eliminar este precio"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Calculated Unit Price and Preferred Button */}
                          <div className="flex items-center justify-between pt-1 text-[11px] border-t border-slate-800/60">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-400">Unitario:</span>
                              {u > 0 ? (
                                <span className="font-bold text-[#e0a96d]">${u.toFixed(3)} / ud</span>
                              ) : (
                                <span className="text-slate-500 italic">Ingresa precio y cantidad</span>
                              )}
                            </div>

                            {st.storeName && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingItem({ ...editingItem, preferredStore: st.storeName });
                                }}
                                className={`flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold transition-all cursor-pointer ${
                                  isPref
                                    ? 'bg-[#e0a96d]/20 text-[#e0a96d] border border-[#e0a96d]/40'
                                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800 border border-transparent'
                                }`}
                              >
                                <Star className={`w-3 h-3 ${isPref ? 'fill-[#e0a96d] text-[#e0a96d]' : ''}`} />
                                <span>{isPref ? 'Tienda Preferida' : 'Marcar preferida'}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Notes */}
              <div className="pt-2 border-t border-slate-800">
                <label className="block text-xs font-semibold text-slate-400 mb-1">Notas de Rendimiento / Observaciones</label>
                <textarea
                  rows="2"
                  value={editingItem.notes || ''}
                  onChange={(e) => setEditingItem({ ...editingItem, notes: e.target.value })}
                  placeholder="Ej. Rinde 2 meses, consistencia ligera, comprar solo en oferta..."
                  className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-4 mt-3 border-t border-slate-800/80 shrink-0">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2.5 px-4 rounded-lg cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="btn-rose-gold text-xs font-bold py-2.5 px-5 rounded-lg cursor-pointer transition-all shadow-md flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Guardar Cambios</span>
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Quick Add Price / Subproduct Modal Dialog (with Live Registered Comparison) */}
      {addingStoreToItem && createPortal(
        <div className="fixed inset-0 bg-[#0b0c10]/85 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <form onSubmit={(e) => handleAddStorePrice(e, 'save_only')} className="bg-[#171a24] border border-[#e0a96d]/25 rounded-2xl p-6 max-w-lg w-full shadow-2xl animate-modal-pop my-auto max-h-[90vh] flex flex-col">
            <div className="flex justify-between items-center mb-4 pb-3 border-b border-slate-800/80 shrink-0">
              <div>
                <h3 className="text-md font-bold text-slate-100 font-outfit">Agregar Precio o Subproducto</h3>
                <p className="text-[10px] text-slate-400 mt-0.5">Para: <strong>{addingStoreToItem.name}</strong> (compara al instante con tus registros)</p>
              </div>
              <button 
                type="button"
                onClick={() => setAddingStoreToItem(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer p-1 rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            
            <div className="space-y-3.5 overflow-y-auto pr-1 flex-1 py-1 custom-scrollbar">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Establecimiento / Tienda *</label>
                  <input
                    type="text"
                    list="stores-preset-list"
                    placeholder="Ej. Costco, Walmart, Farmacia..."
                    value={newStoreName}
                    onChange={(e) => setNewStoreName(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                    required
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-semibold text-slate-400">Subproducto / Marca (Opcional)</label>
                    <Tag className="w-3 h-3 text-[#e0a96d]" />
                  </div>
                  <input
                    type="text"
                    placeholder="Ej. Pechuga de Pavo San Rafael, FUD..."
                    value={newStoreVariety}
                    onChange={(e) => setNewStoreVariety(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Precio Total ($) *</label>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="Ej. 195.50"
                    value={newStorePrice}
                    onChange={(e) => setNewStorePrice(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Cantidad (Uds/Grs/Ml) *</label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ej. 12 (rollos) o 250 (grs)"
                    value={newStoreQty}
                    onChange={(e) => setNewStoreQty(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                    required
                  />
                </div>
              </div>

              {/* Live Comparison against User's Registered Data */}
              {(() => {
                const liveEval = evaluateInStorePriceAgainstRegistered({
                  productQuery: addingStoreToItem.name,
                  varietyQuery: newStoreVariety,
                  storeName: newStoreName,
                  price: newStorePrice,
                  quantity: newStoreQty,
                  householdItems: safeItemsList,
                  explicitTargetItem: addingStoreToItem
                });

                return (
                  <div className="p-3 rounded-xl bg-[#0b0c10] border border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-slate-200 flex items-center gap-1.5">
                        <Scale className="w-3.5 h-3.5 text-[#e0a96d]" />
                        <span>Comparativa con tus precios ya registrados:</span>
                      </span>
                      {liveEval.hasCandidatePrice && (
                        <span className="text-[11px] font-bold text-[#e0a96d]">
                          Aquí: ${liveEval.candidateUnitPrice.toFixed(3)} / ud
                        </span>
                      )}
                    </div>

                    {liveEval.decisionVerdict && (
                      <div className={`p-2.5 rounded-lg border text-xs space-y-1 ${
                        liveEval.decisionVerdict.color === 'emerald'
                          ? 'bg-emerald-500/10 border-emerald-500/35 text-emerald-200'
                          : liveEval.decisionVerdict.color === 'amber'
                          ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                          : liveEval.decisionVerdict.color === 'rose'
                          ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                          : 'bg-blue-500/10 border-blue-500/35 text-blue-200'
                      }`}>
                        <div className="font-bold flex items-center gap-1.5">
                          <span>{liveEval.decisionVerdict.badge}:</span>
                          <span>{liveEval.decisionVerdict.title}</span>
                        </div>
                        <p className="text-[11px] opacity-90 leading-relaxed">
                          {liveEval.decisionVerdict.message}
                        </p>
                      </div>
                    )}

                    {liveEval.registeredEntries.length > 0 ? (
                      <div className="space-y-1 max-h-36 overflow-y-auto pr-1 custom-scrollbar">
                        {liveEval.registeredEntries.map((re, rIdx) => (
                          <div
                            key={rIdx}
                            className={`flex items-center justify-between text-[11px] p-1.5 rounded border ${
                              re.isSameOrSimilarVariety
                                ? 'bg-amber-500/10 border-amber-500/30 text-amber-100'
                                : 'bg-[#171a24] border-slate-800 text-slate-300'
                            }`}
                          >
                            <div className="truncate pr-2">
                              <span className="font-bold text-slate-100">{re.storeName}</span>
                              {re.variety && <span className="text-amber-300"> ({re.variety})</span>}
                              <span className="text-[10px] text-slate-400 ml-1">
                                [📅 {formatDisplayDate(re.updatedAt)}]
                              </span>
                            </div>
                            <div className="shrink-0 font-semibold text-right">
                              <span>${re.price.toFixed(2)}</span>
                              <span className="text-[10px] text-slate-400"> / {re.quantity}u </span>
                              <span className="text-[#e0a96d] font-bold">(${re.unitPrice.toFixed(3)}/u)</span>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 italic">
                        Aún no tenías otros precios registrados para este insumo.
                      </p>
                    )}
                  </div>
                );
              })()}

              {/* Optional Opinion and Favorite rating for this variety */}
              <div className="p-3 rounded-xl bg-[#0b0c10] border border-[#e0a96d]/20 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-amber-400" />
                    <span>Opinión del Subproducto</span>
                  </label>
                  
                  {/* Favorite checkbox toggle */}
                  <label className="flex items-center gap-1.5 cursor-pointer text-[11px] font-semibold text-amber-300">
                    <input
                      type="checkbox"
                      checked={newStoreIsFavorite}
                      onChange={(e) => setNewStoreIsFavorite(e.target.checked)}
                      className="rounded border-[#e0a96d]/40 text-[#e0a96d] focus:ring-0 cursor-pointer"
                    />
                    <span>⭐ Marcar como favorito</span>
                  </label>
                </div>

                {/* Rating selector buttons */}
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-[10px] text-slate-400">Calificación:</span>
                  <button
                    type="button"
                    onClick={() => setNewStoreRating('liked')}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                      newStoreRating === 'liked'
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                        : 'text-slate-400 hover:text-slate-200 bg-slate-800/80 border border-slate-700/60'
                    }`}
                  >
                    <span>👍 Me gustó</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewStoreRating('neutral')}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                      newStoreRating === 'neutral'
                        ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                        : 'text-slate-400 hover:text-slate-200 bg-slate-800/80 border border-slate-700/60'
                    }`}
                  >
                    <span>😐 Regular</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNewStoreRating('disliked')}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold flex items-center gap-1 cursor-pointer transition-all ${
                      newStoreRating === 'disliked'
                        ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                        : 'text-slate-400 hover:text-slate-200 bg-slate-800/80 border border-slate-700/60'
                    }`}
                  >
                    <span>👎 No me gustó</span>
                  </button>
                </div>

                {/* Opinion comment input */}
                <div>
                  <input
                    type="text"
                    placeholder={`Comentario (ej. "Es mi favorito hasta ahorita", "Sabor rico")...`}
                    value={newStoreOpinion}
                    onChange={(e) => setNewStoreOpinion(e.target.value)}
                    className="w-full bg-[#171a24] border border-[#e0a96d]/20 rounded-lg py-1.5 px-2.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-4 mt-2 border-t border-slate-800/80 shrink-0">
              <button
                type="button"
                onClick={() => setAddingStoreToItem(null)}
                className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2 px-3 rounded-lg cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 text-xs font-bold py-2 px-3.5 rounded-lg cursor-pointer transition-all"
              >
                💾 Solo Guardar Precio
              </button>
              <button
                type="button"
                onClick={(e) => handleAddStorePrice(e, 'bought')}
                className="btn-rose-gold text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-all shadow-md"
              >
                🛒 Comprar y Guardar Precio
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* ===================================================================== */}
      {/* MODAL 3: "ESTOY EN LA TIENDA Y VEO EL PRECIO" — COTIZADOR Y DECISIÓN  */}
      {/* ("Si estoy en la tienda y veo el precio pueda agregarla y decirme si  */}
      {/*  en otras tiendas tienen ese producto u otro similar comparado solo   */}
      {/*  con los que yo ya registré, con su fecha y precio, para tomar la     */}
      {/*  opción de comprar el producto o no")                                 */}
      {/* ===================================================================== */}
      {inStoreChecker && createPortal(
        <div className="fixed inset-0 bg-[#0b0c10]/85 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-[#171a24] border border-[#e0a96d]/35 rounded-2xl p-5 sm:p-6 max-w-2xl w-full shadow-2xl animate-modal-pop my-auto max-h-[92vh] flex flex-col">
            <div className="flex justify-between items-start gap-3 mb-4 pb-3 border-b border-slate-800/80 shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30">
                  <Scale className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-100 font-outfit">
                    Estoy en la Tienda: Cotizar Precio y Comparar con mis Registros
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Compara exclusivamente contra los productos, marcas, precios y fechas que tú ya registraste para decidir si te conviene comprarlo hoy.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInStoreChecker(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer p-1.5 rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Cerrar cotizador"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {(() => {
              const liveAnalysis = evaluateInStorePriceAgainstRegistered({
                productQuery: inStoreChecker.productName,
                varietyQuery: inStoreChecker.variety,
                storeName: inStoreChecker.storeName,
                price: inStoreChecker.price,
                quantity: inStoreChecker.quantity,
                householdItems: safeItemsList,
                explicitTargetItem: inStoreChecker.targetItem
              });

              const knownVarieties = Array.from(new Set(
                liveAnalysis.matchedItems.flatMap(it => [
                  ...(it.subproducts || []),
                  ...(it.stores || []).map(s => s.variety)
                ]).filter(Boolean)
              ));

              return (
                <>
                  <div className="space-y-4 overflow-y-auto pr-1 flex-1 py-1 custom-scrollbar">
                    {/* Store & Product Selection */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#0b0c10] p-3.5 rounded-xl border border-slate-800">
                      <div className="sm:col-span-4">
                        <label className="block text-[11px] font-bold text-emerald-300 mb-1">
                          🏪 Tienda donde estás *
                        </label>
                        <input
                          type="text"
                          list="stores-preset-list"
                          value={inStoreChecker.storeName}
                          onChange={(e) => setInStoreChecker({ ...inStoreChecker, storeName: e.target.value })}
                          placeholder="Ej. Sam's Club, Costco..."
                          className="w-full bg-[#171a24] border border-emerald-500/35 rounded-lg py-2 px-3 text-slate-100 text-xs font-semibold focus:outline-none focus:border-emerald-400"
                        />
                      </div>

                      <div className="sm:col-span-5">
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          📦 Producto Principal *
                        </label>
                        <input
                          type="text"
                          value={inStoreChecker.productName}
                          onChange={(e) => {
                            const val = e.target.value;
                            const exactMatch = safeItemsList.find(
                              i => normalizeString(i.name) === normalizeString(val)
                            );
                            setInStoreChecker({
                              ...inStoreChecker,
                              productName: val,
                              targetItem: exactMatch || null,
                              category: exactMatch ? exactMatch.category : inStoreChecker.category
                            });
                          }}
                          placeholder="Busca con o sin acento (ej. mas, más, jamon, papel)..."
                          className="w-full bg-[#171a24] border border-[#e0a96d]/25 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                        />
                        {/* Accent-insensitive quick product selector (replaces accent-strict browser datalist) */}
                        {(() => {
                          const qText = (inStoreChecker.productName || '').trim();
                          if (qText.length < 2) return null;
                          const isExactCurrent = inStoreChecker.targetItem &&
                            normalizeString(qText) === normalizeString(inStoreChecker.targetItem.name);
                          if (isExactCurrent) return null;

                          const matchingItems = safeItemsList
                            .map(it => ({ item: it, score: scoreHouseholdItemSearch(qText, it) }))
                            .filter(entry => entry.score > 0)
                            .sort((a, b) => b.score - a.score)
                            .slice(0, 5)
                            .map(entry => entry.item);

                          if (matchingItems.length === 0) return null;

                          return (
                            <div className="mt-1.5 p-2 rounded-lg bg-[#171a24] border border-[#e0a96d]/35 space-y-1">
                              <span className="block text-[10px] font-bold text-emerald-300">
                                ✓ Selecciona de tus productos registrados:
                              </span>
                              <div className="flex flex-wrap gap-1.5">
                                {matchingItems.map(mIt => (
                                  <button
                                    key={mIt.id}
                                    type="button"
                                    onClick={() => setInStoreChecker({
                                      ...inStoreChecker,
                                      productName: mIt.name,
                                      targetItem: mIt,
                                      category: mIt.category || inStoreChecker.category,
                                      variety: inStoreChecker.variety || mIt.favoriteVariety || ''
                                    })}
                                    className="px-2 py-1 rounded bg-[#0b0c10] hover:bg-[#e0a96d] text-slate-100 hover:text-[#0b0c10] border border-[#e0a96d]/30 text-[11px] font-semibold transition-all cursor-pointer"
                                  >
                                    {mIt.name}
                                  </button>
                                ))}
                              </div>
                            </div>
                          );
                        })()}
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-400 mb-1">
                          Categoría
                        </label>
                        <select
                          value={inStoreChecker.category || 'Despensa'}
                          onChange={(e) => setInStoreChecker({ ...inStoreChecker, category: e.target.value })}
                          className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-2 px-2.5 text-slate-200 text-xs focus:outline-none focus:border-[#e0a96d]"
                        >
                          {categories.filter(c => c !== 'All').map(cat => (
                            <option key={cat} value={cat}>{cat}</option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Variety & Price seen in store */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-[#0b0c10] p-3.5 rounded-xl border border-[#e0a96d]/25">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] font-bold text-amber-300 mb-1">
                          🏷️ Marca / Subproducto / Equivalente que ves
                        </label>
                        <input
                          type="text"
                          list="known-varieties-datalist"
                          value={inStoreChecker.variety}
                          onChange={(e) => setInStoreChecker({ ...inStoreChecker, variety: e.target.value })}
                          placeholder="Ej. FUD Virginia de Pavo, San Rafael, Kirkland..."
                          className="w-full bg-[#171a24] border border-amber-500/30 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-amber-400"
                        />
                        <datalist id="known-varieties-datalist">
                          {knownVarieties.map(v => (
                            <option key={v} value={v} />
                          ))}
                        </datalist>
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-[#e0a96d] mb-1">
                          💲 Precio en tienda ($) *
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={inStoreChecker.price}
                          onChange={(e) => setInStoreChecker({ ...inStoreChecker, price: e.target.value })}
                          placeholder="Ej. 58.00"
                          className="w-full bg-[#171a24] border border-[#e0a96d]/40 rounded-lg py-2 px-3 text-slate-100 text-xs font-bold focus:outline-none focus:border-[#e0a96d]"
                        />
                      </div>

                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-bold text-slate-300 mb-1">
                          ⚖️ Cantidad (Grs/Uds) *
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          value={inStoreChecker.quantity}
                          onChange={(e) => setInStoreChecker({ ...inStoreChecker, quantity: e.target.value })}
                          placeholder="Ej. 250 o 1000"
                          className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-2 px-3 text-slate-100 text-xs font-bold focus:outline-none focus:border-[#e0a96d]"
                        />
                      </div>

                      {liveAnalysis.hasCandidatePrice && (
                        <div className="sm:col-span-12 pt-1 flex items-center justify-between text-xs border-t border-slate-800/80">
                          <span className="text-slate-400">
                            Costo unitario calculado en <strong>{inStoreChecker.storeName || 'esta tienda'}</strong>:
                          </span>
                          <span className="text-sm font-extrabold text-[#e0a96d]">
                            ${liveAnalysis.candidateUnitPrice.toFixed(3)} por unidad ({inStoreChecker.quantity} u por ${liveAnalysis.candidatePriceNum.toFixed(2)})
                          </span>
                        </div>
                      )}
                    </div>

                    {/* ANTI-ERROR ALERT IF PRODUCT OR VARIETY IS MARKED AS DO-NOT-BUY */}
                    {(() => {
                      const dnbMatches = findMatchingDoNotBuy(
                        inStoreChecker.productName || inStoreChecker.targetItem?.name || '',
                        inStoreChecker.variety || ''
                      );
                      if (dnbMatches.length === 0) return null;
                      return (
                        <div className="p-4 rounded-xl bg-rose-950/65 border-2 border-rose-500/80 text-rose-100 space-y-1.5 shadow-lg animate-fade-in">
                          <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-rose-300">
                            <ShieldAlert className="w-5 h-5 text-rose-400 shrink-0" />
                            <span>🚨 ¡ALTO! ESTE PRODUCTO ESTÁ EN TU LISTA DE &quot;NO COMPRAR&quot;</span>
                          </div>
                          <ul className="space-y-1 text-xs pl-6 list-disc text-rose-100">
                            {dnbMatches.map(m => (
                              <li key={m.id}>
                                <strong>{m.variety ? `${m.name} (${m.variety})` : m.name}</strong>
                                {m.reason ? ` — Motivo guardado: ${m.reason}` : ''}
                                <span className="text-[10px] text-rose-300 ml-1">[{m.sourceLabel}]</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      );
                    })()}

                    {/* REAL-TIME DECISION VERDICT BANNER */}
                    {liveAnalysis.decisionVerdict && (
                      <div className={`p-4 rounded-xl border-2 space-y-1.5 shadow-lg ${
                        liveAnalysis.decisionVerdict.color === 'emerald'
                          ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-100'
                          : liveAnalysis.decisionVerdict.color === 'amber'
                          ? 'bg-amber-500/10 border-amber-500/50 text-amber-100'
                          : liveAnalysis.decisionVerdict.color === 'rose'
                          ? 'bg-rose-500/10 border-rose-500/50 text-rose-100'
                          : 'bg-blue-500/10 border-blue-500/50 text-blue-100'
                      }`}>
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-extrabold uppercase tracking-wide px-2.5 py-0.5 rounded-full bg-black/30">
                            {liveAnalysis.decisionVerdict.badge}
                          </span>
                          <span className="text-[11px] font-semibold opacity-80">
                            Basado 100% en tus registros previos
                          </span>
                        </div>
                        <h4 className="text-sm sm:text-base font-bold font-outfit">
                          {liveAnalysis.decisionVerdict.title}
                        </h4>
                        <p className="text-xs leading-relaxed opacity-95">
                          {liveAnalysis.decisionVerdict.message}
                        </p>
                      </div>
                    )}

                    {/* REGISTERED PRICES IN OTHER STORES & EQUIVALENTS (Strict User Data Only) */}
                    <div className="p-4 rounded-xl bg-[#0b0c10] border border-slate-800 space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-800 pb-2">
                        <div>
                          <h4 className="text-xs font-bold text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
                            <Store className="w-4 h-4 text-[#e0a96d]" />
                            <span>Tus Precios y Productos Similares Ya Registrados ({liveAnalysis.registeredEntries.length})</span>
                          </h4>
                          <p className="text-[10px] text-slate-400">
                            Comparando con lo que tú ya registraste en tu historial (incluyendo fecha, tienda y subproducto)
                          </p>
                        </div>
                      </div>

                      {liveAnalysis.registeredEntries.length === 0 ? (
                        <div className="p-4 text-center text-xs text-slate-400 italic">
                          No se encontraron registros previos de "{inStoreChecker.productName || 'este producto'}" en tu comparador. Al guardarlo hoy será tu primera referencia.
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {liveAnalysis.registeredEntries.map((entry, idx) => {
                            const isCheapestReg = idx === 0;
                            const diffFromCandidate = liveAnalysis.hasCandidatePrice
                              ? liveAnalysis.candidateUnitPrice - entry.unitPrice
                              : 0;
                            const pctFromCandidate = (liveAnalysis.hasCandidatePrice && entry.unitPrice > 0)
                              ? (diffFromCandidate / entry.unitPrice) * 100
                              : 0;

                            return (
                              <div
                                key={`${entry.storeName}-${entry.variety}-${idx}`}
                                className={`p-3 rounded-xl border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 transition-all ${
                                  entry.isSameOrSimilarVariety
                                    ? 'bg-amber-500/10 border-amber-500/40'
                                    : isCheapestReg
                                    ? 'bg-emerald-500/5 border-emerald-500/35'
                                    : 'bg-[#171a24] border-slate-800'
                                }`}
                              >
                                <div className="space-y-1">
                                  <div className="flex items-center gap-1.5 flex-wrap">
                                    <span className="font-bold text-slate-100 text-sm">
                                      {entry.storeName}
                                    </span>
                                    {entry.isSameStore && (
                                      <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                        Misma tienda (registro anterior)
                                      </span>
                                    )}
                                    {entry.variety ? (
                                      <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                                        <Tag className="w-3 h-3" />
                                        <span>{entry.variety}</span>
                                      </span>
                                    ) : (
                                      <span className="text-[10px] text-slate-400">({entry.itemName})</span>
                                    )}
                                    {entry.isSameOrSimilarVariety && (
                                      <span className="text-[9.5px] font-extrabold px-1.5 py-0.2 rounded bg-amber-400 text-slate-950">
                                        Misma marca / equivalente
                                      </span>
                                    )}
                                    {entry.isFavoriteVariety && (
                                      <span className="text-[10px] font-bold text-amber-300 flex items-center gap-0.5">
                                        <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                                        <span>Tu Favorito</span>
                                      </span>
                                    )}
                                    {isCheapestReg && (
                                      <span className="text-[9.5px] font-bold px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                        🏆 Tu mejor precio registrado
                                      </span>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-3 text-[11px] text-slate-400 flex-wrap">
                                    <span className="flex items-center gap-1 text-slate-300 font-medium">
                                      <Calendar className="w-3 h-3 text-[#e0a96d]" />
                                      <span>Registrado el: <strong>{formatDisplayDate(entry.updatedAt)}</strong> ({entry.updatedAt})</span>
                                    </span>
                                    {entry.opinion && (
                                      <span className="italic text-slate-300">
                                        💬 "{entry.opinion}"
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="sm:text-right shrink-0 space-y-0.5 border-t sm:border-t-0 pt-2 sm:pt-0 border-slate-800">
                                  <div className="text-sm font-bold text-slate-100">
                                    ${entry.price.toFixed(2)} <span className="text-[11px] font-normal text-slate-400">por {entry.quantity} u</span>
                                  </div>
                                  <div className="text-xs font-bold text-[#e0a96d]">
                                    ${entry.unitPrice.toFixed(3)} / ud
                                  </div>
                                  {liveAnalysis.hasCandidatePrice && (
                                    <div className={`text-[10px] font-bold ${
                                      diffFromCandidate < -0.0001
                                        ? 'text-emerald-400'
                                        : diffFromCandidate > 0.0001
                                        ? 'text-rose-400'
                                        : 'text-blue-300'
                                    }`}>
                                      {diffFromCandidate < -0.0001
                                        ? `Hoy ahorras ${Math.abs(pctFromCandidate).toFixed(1)}% vs este registro`
                                        : diffFromCandidate > 0.0001
                                        ? `En ${entry.storeName} estaba ${pctFromCandidate.toFixed(1)}% más barato`
                                        : 'Mismo precio por unidad'}
                                    </div>
                                  )}
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Decision Action Buttons */}
                  <div className="pt-4 mt-3 border-t border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInStoreChecker(null)}
                      className="py-2.5 px-4 rounded-xl border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold cursor-pointer transition-all"
                    >
                      ✕ No comprar ni guardar
                    </button>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleSaveInStoreDecision('save_only')}
                        className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/35 text-xs font-bold cursor-pointer transition-all flex items-center justify-center gap-1.5"
                      >
                        <Save className="w-3.5 h-3.5" />
                        <span>💾 No Comprar Hoy, Solo Guardar Precio</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveInStoreDecision('bought')}
                        className="btn-rose-gold py-2.5 px-5 rounded-xl text-xs font-bold cursor-pointer transition-all shadow-lg flex items-center justify-center gap-1.5"
                      >
                        <ShoppingCart className="w-4 h-4" />
                        <span>🛒 ¡Sí Comprar! Guardar Precio y Marcar Comprado</span>
                      </button>
                    </div>
                  </div>
                </>
              );
            })()}
          </div>
        </div>,
        document.body
      )}

      {/* Similar Product Confirmation / Subproduct Comparison Prompt Modal */}
      {similarProductPrompt && createPortal(
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in overflow-y-auto">
          <div className="bg-[#171a24] border border-[#e0a96d]/40 rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 animate-scale-up my-auto">
            <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                  <ArrowUpDown className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h3 className="text-base font-bold text-slate-100 font-outfit">
                      Posible Similitud — ¿Agregar como subproducto o variedad?
                    </h3>
                  </div>
                  <p className="text-xs text-slate-400">
                    {similarProductPrompt.topMatch?.matchType === 'subproduct'
                      ? `Detectamos que ya registraste la variedad "${similarProductPrompt.topMatch.matchedSubproduct}" dentro de "${similarProductPrompt.similarProduct.name}".`
                      : `Detectamos que ya tienes "${similarProductPrompt.similarProduct.name}". Puedes guardarlo como subproducto para mantener tu comparador ordenado.`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSimilarProductPrompt(null)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer p-1 rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Cerrar modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* If multiple matches found (e.g. name match + subproduct match on another item), let user pick */}
            {similarProductPrompt.matches && similarProductPrompt.matches.length > 1 && (
              <div className="p-3 bg-[#0b0c10] border border-amber-500/20 rounded-xl space-y-2">
                <span className="text-[11px] font-bold text-amber-300">
                  Coincidencias encontradas ({similarProductPrompt.matches.length}):
                </span>
                <div className="space-y-1.5">
                  {similarProductPrompt.matches.map(({ item: mItem, matchType, matchedSubproduct }, idx) => {
                    const isSelected = mItem.id === similarProductPrompt.similarProduct.id;
                    const altSuggested = matchType === 'subproduct'
                      ? (deriveVarietySuggestion(similarProductPrompt.newName, mItem.name) || matchedSubproduct)
                      : deriveVarietySuggestion(similarProductPrompt.newName, mItem.name);

                    return (
                      <div
                        key={mItem.id || idx}
                        onClick={() => {
                          setSimilarProductPrompt(prev => ({
                            ...prev,
                            similarProduct: mItem,
                            topMatch: similarProductPrompt.matches[idx],
                            suggestedVariety: altSuggested
                          }));
                        }}
                        className={`p-2 rounded-lg border text-xs flex items-center justify-between cursor-pointer transition-all ${
                          isSelected
                            ? 'bg-amber-500/15 border-amber-500/40 text-amber-200'
                            : 'bg-slate-900/60 border-slate-800 text-slate-300 hover:bg-slate-800'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold text-slate-100">{mItem.name}</span>
                          <span className="text-[10px] text-slate-400">({mItem.category})</span>
                          {matchType === 'subproduct' && (
                            <span className="text-[10px] text-amber-300 bg-amber-500/20 px-1.5 py-0.2 rounded border border-amber-500/30">
                              Tiene variedad "{matchedSubproduct}"
                            </span>
                          )}
                          {matchType === 'name' && (
                            <span className="text-[10px] text-emerald-300 bg-emerald-500/20 px-1.5 py-0.2 rounded border border-emerald-500/30">
                              Mismo Producto
                            </span>
                          )}
                        </div>
                        <span className="text-[10px] font-semibold text-[#e0a96d]">
                          {isSelected ? '✓ Seleccionado' : 'Seleccionar'}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Comparison Cards Side-by-Side */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Existing Product */}
              <div className="p-3.5 rounded-xl bg-[#0b0c10] border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-amber-400 bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/20">
                    Ya Registrado 🏠
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {similarProductPrompt.similarProduct.category}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-100 truncate" title={similarProductPrompt.similarProduct.name}>
                  {similarProductPrompt.similarProduct.name}
                </h4>

                {similarProductPrompt.similarProduct.favoriteVariety && (
                  <div className="text-[11px] text-amber-400 font-medium flex items-center gap-1">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    <span>Favorito: <strong>{similarProductPrompt.similarProduct.favoriteVariety}</strong></span>
                  </div>
                )}

                {similarProductPrompt.topMatch?.matchedSubproduct && similarProductPrompt.similarProduct.varietyOpinions?.[similarProductPrompt.topMatch.matchedSubproduct]?.opinion && (
                  <div className="text-[10.5px] text-slate-300 italic bg-slate-900/90 p-1.5 rounded border border-slate-800">
                    💬 "{similarProductPrompt.similarProduct.varietyOpinions[similarProductPrompt.topMatch.matchedSubproduct].opinion}"
                  </div>
                )}

                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-semibold text-slate-400 block">Precios actuales:</span>
                  {Array.isArray(similarProductPrompt.similarProduct.stores) && similarProductPrompt.similarProduct.stores.length > 0 ? (
                    similarProductPrompt.similarProduct.stores.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs p-1.5 rounded bg-slate-900 border border-slate-800">
                        <span className="text-slate-300 font-medium truncate">
                          {s.storeName}{s.variety ? ` (${s.variety})` : ''}
                        </span>
                        <span className="font-bold text-[#e0a96d] shrink-0 ml-1">
                          ${s.price} {s.quantity > 1 ? `(${s.quantity} u)` : ''}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">Sin precios registrados</p>
                  )}
                </div>
              </div>

              {/* New Product/Store being added */}
              <div className="p-3.5 rounded-xl bg-[#0b0c10] border border-[#e0a96d]/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase text-[#e0a96d] bg-[#e0a96d]/10 px-2 py-0.5 rounded border border-[#e0a96d]/20">
                    Nuevo que intentas guardar ✨
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {similarProductPrompt.newCategory}
                  </span>
                </div>
                <h4 className="text-sm font-bold text-slate-100 truncate" title={similarProductPrompt.newName}>
                  {similarProductPrompt.newName}
                </h4>

                <div className="space-y-1.5 pt-1">
                  <span className="text-[10px] font-semibold text-slate-400 block">Nuevos precios a ingresar:</span>
                  {Array.isArray(similarProductPrompt.validStores) && similarProductPrompt.validStores.length > 0 ? (
                    similarProductPrompt.validStores.map((s, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs p-1.5 rounded bg-slate-900 border border-slate-800">
                        <span className="text-slate-300 font-medium truncate">
                          {s.storeName}{s.variety ? ` (${s.variety})` : ''}
                        </span>
                        <span className="font-bold text-emerald-400 shrink-0 ml-1">
                          ${s.price} {s.quantity > 1 ? `(${s.quantity} u)` : ''}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-[11px] text-slate-500 italic">No capturaste tiendas aún</p>
                  )}
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-2">
              <div className="flex flex-col sm:flex-row items-stretch gap-2">
                {similarProductPrompt.suggestedVariety && (
                  <button
                    type="button"
                    onClick={() => handleMergeAndCompareWithExisting(
                      similarProductPrompt.similarProduct,
                      similarProductPrompt.validStores,
                      similarProductPrompt.newNotes,
                      similarProductPrompt.suggestedVariety
                    )}
                    title={`Guardar "${similarProductPrompt.suggestedVariety}" en "${similarProductPrompt.similarProduct.name}"`}
                    className="btn-rose-gold flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all"
                  >
                    <Tag className="w-4 h-4 shrink-0" />
                    <span>Agregar como subproducto</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleMergeAndCompareWithExisting(
                    similarProductPrompt.similarProduct,
                    similarProductPrompt.validStores,
                    similarProductPrompt.newNotes
                  )}
                  className={`flex-1 py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 cursor-pointer transition-all ${
                    similarProductPrompt.suggestedVariety
                      ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      : 'btn-rose-gold shadow-lg'
                  }`}
                >
                  <ArrowUpDown className="w-4 h-4 shrink-0" />
                  <span>Comparar en "{similarProductPrompt.similarProduct.name}"</span>
                </button>
              </div>

              <p className="text-[10px] text-center text-slate-400">
                Añadirá la información a la ficha existente para comparar precios y evitar tener múltiples tarjetas del mismo insumo.
              </p>

              <div className="flex flex-col sm:flex-row items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => executeSaveNewItem(
                    similarProductPrompt.newName,
                    similarProductPrompt.newCategory,
                    similarProductPrompt.validStores,
                    similarProductPrompt.newVerdict,
                    similarProductPrompt.newNotes
                  )}
                  className="w-full sm:w-1/2 py-2 px-3 rounded-xl font-bold text-xs bg-slate-800/80 hover:bg-slate-700 text-slate-300 border border-slate-700 flex items-center justify-center gap-1.5 transition-all cursor-pointer"
                >
                  <Plus className="w-4 h-4 text-slate-400" />
                  <span>Crear como producto separado</span>
                </button>

                <button
                  type="button"
                  onClick={() => setSimilarProductPrompt(null)}
                  className="w-full sm:w-1/2 py-2 px-3 rounded-xl font-semibold text-xs text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-all cursor-pointer border border-transparent"
                >
                  Volver a editar formulario
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

    </div>
  );
}
