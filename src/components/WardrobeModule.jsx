import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { 
  Shirt, 
  Check, 
  AlertTriangle, 
  Plus, 
  Trash2, 
  Heart, 
  Award, 
  RefreshCw, 
  X, 
  Sparkles,
  Camera,
  UploadCloud,
  Loader2,
  Image as ImageIcon,
  Key,
  Eye,
  EyeOff,
  Briefcase,
  Compass,
  CheckCircle2,
  BookmarkPlus,
  ArrowRight,
  Wand2,
  Calendar,
  Layers
} from 'lucide-react';
import {
  compressImage,
  analyzeClothingImage,
  generateFallbackClothingFitFeedback,
  analyzeOutfitImage,
  generateFallbackOutfitPhotoAnalysis,
  recommendOutfitForOccasion
} from '../utils/geminiService';
import { sanitizeWardrobeList, sanitizeCustomOutfitList } from '../utils/sanitizers';
import { findSimilarity } from '../utils/similarity';
import SimilarityDialogModal from './SimilarityDialogModal';

export default function WardrobeModule({
  wardrobe,
  setWardrobe,
  customOutfits,
  setCustomOutfits,
  showToast,
  geminiApiKey,
  setGeminiApiKey,
  setActiveModule,
  setCopilotInitialPrompt
}) {
  const safeWardrobe = sanitizeWardrobeList(wardrobe);
  const safeCustomOutfits = sanitizeCustomOutfitList(customOutfits);

  const [activeTab, setActiveTabState] = useState(() => {
    try {
      const saved = localStorage.getItem('aura-tab-wardrobe');
      if (saved && ['closet', 'stylist', 'outfits'].includes(saved)) return saved;
    } catch (e) {}
    return 'closet';
  }); // 'closet' | 'stylist' | 'outfits'
  const setActiveTab = (tab) => {
    setActiveTabState(tab);
    try { localStorage.setItem('aura-tab-wardrobe', tab); } catch (e) {}
  };
  const [categoryFilter, setCategoryFilter] = useState('all');
  
  // Add garment form
  const [isAddingGarment, setIsAddingGarment] = useState(false);
  const [gName, setGName] = useState('');
  const [gCategory, setGCategory] = useState('tops');
  const [gColor, setGColor] = useState('');
  const [gTags, setGTags] = useState('');
  const [gImage, setGImage] = useState('');
  const [gFitFeedback, setGFitFeedback] = useState(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);

  // Body Type & Fit Critique Modal State
  const [bodyTypeProfile, setBodyTypeProfile] = useState(() => {
    return localStorage.getItem('aura-wardrobe-body-profile') || 'Curvy / Reloj de arena (definir cintura, estilizar cadera y busto sin agregar volumen)';
  });
  const [activeFitModalGarmentId, setActiveFitModalGarmentId] = useState(null);
  const [isAnalyzingExistingFit, setIsAnalyzingExistingFit] = useState(false);

  useEffect(() => {
    localStorage.setItem('aura-wardrobe-body-profile', bodyTypeProfile);
  }, [bodyTypeProfile]);

  const bodyTypeOptions = [
    {
      id: 'curvy',
      label: '⏳ Curvy / Reloj de Arena (Definir cintura y alargar silueta)',
      value: 'Curvy / Reloj de arena (definir cintura, estilizar cadera y busto sin agregar volumen)'
    },
    {
      id: 'pear',
      label: '🍐 Triángulo / Pera (Equilibrar hombros con cadera y estilizar piernas)',
      value: 'Triángulo / Pera (equilibrar línea de hombros con cadera, definir cintura y alargar piernas)'
    },
    {
      id: 'rectangle',
      label: '📐 Rectángulo (Crear definición en cintura y curvas armónicas)',
      value: 'Rectángulo (crear definición visual en cintura, aportar estructura y curvas armónicas)'
    },
    {
      id: 'inverted',
      label: '🔻 Triángulo Invertido (Suavizar hombros y dar caída fluida abajo)',
      value: 'Triángulo Invertido (suavizar línea de hombros con escotes en V y dar volumen equilibrado en cadera)'
    },
    {
      id: 'apple',
      label: '🍎 Oval / Manzana (Estilizar torso con líneas verticales y tiro alto)',
      value: 'Oval / Manzana (estilizar zona media con líneas verticales, corte imperio/V y caída estructurada)'
    }
  ];

  // Gemini API Key inline modal
  const [showApiKeyModal, setShowApiKeyModal] = useState(false);
  const [tempApiKey, setTempApiKey] = useState('');
  const [showTempKey, setShowTempKey] = useState(false);
  const [similarPrompt, setSimilarPrompt] = useState(null);

  // Lock body scroll when API Key modal is open
  useEffect(() => {
    if (showApiKeyModal) {
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [showApiKeyModal]);
  
  // Add custom outfit form
  const [isAddingOutfit, setIsAddingOutfit] = useState(false);
  const [outfitName, setOutfitName] = useState('');
  const [selectedGarments, setSelectedGarments] = useState([]);
  const [outfitFilter, setOutfitFilter] = useState('all'); // 'all' | 'favorites'

  // Outfit Photo Evaluator & Element Separator state
  const [isEvaluatingOutfitPhoto, setIsEvaluatingOutfitPhoto] = useState(true);
  const [outfitPhotoImage, setOutfitPhotoImage] = useState('');
  const [outfitPhotoNotes, setOutfitPhotoNotes] = useState('');
  const [isAnalyzingOutfitPhoto, setIsAnalyzingOutfitPhoto] = useState(false);
  const [outfitPhotoAnalysis, setOutfitPhotoAnalysis] = useState(null);
  const [newElementDraftName, setNewElementDraftName] = useState('');
  const [newElementDraftCategory, setNewElementDraftCategory] = useState('tops');
  const [newElementDraftColor, setNewElementDraftColor] = useState('');

  // AI Stylist by Occasion states
  const [selectedOccasionPreset, setSelectedOccasionPreset] = useState('Junta de Trabajo / Ejecutiva');
  const [customOccasion, setCustomOccasion] = useState('');
  const [isGeneratingOutfit, setIsGeneratingOutfit] = useState(false);
  const [recommendedOutfit, setRecommendedOutfit] = useState(null);

  const presetOccasions = [
    { id: 'work', label: 'Junta de Trabajo / Ejecutiva', icon: '💼', desc: 'Formal, pulcro y estructurado' },
    { id: 'cafe', label: 'Café de Negocios / Casual', icon: '☕', desc: 'Smart casual moderno y relajado' },
    { id: 'creative', label: 'Reunión Creativa / Tech Chic', icon: '🎨', desc: 'Expresivo con toques de diseño' },
    { id: 'dinner', label: 'Cena / Salida Social', icon: '🍷', desc: 'Elegante, sobrio y sofisticado' },
    { id: 'comfort', label: 'Día Casual / Home Office', icon: '🌿', desc: 'Máximo confort y silueta limpia' },
    { id: 'gala', label: 'Evento Especial / Gala', icon: '✨', desc: 'Impecable y distinguido' }
  ];

  const cleanGarments = safeWardrobe.filter(item => item && item.isClean);
  const cleanCountByCategory = {
    tops: cleanGarments.filter(g => g && g.category === 'tops').length,
    bottoms: cleanGarments.filter(g => g && g.category === 'bottoms').length,
    outerwear: cleanGarments.filter(g => g && g.category === 'outerwear').length,
    footwear: cleanGarments.filter(g => g && g.category === 'footwear').length,
    accessories: cleanGarments.filter(g => g && g.category === 'accessories').length,
    intimates: cleanGarments.filter(g => g && g.category === 'intimates').length
  };

  const categories = {
    tops: 'Tops / Blusas / Playeras',
    bottoms: 'Pantalones / Cargo / Leggings',
    outerwear: 'Abrigos / Sudaderas / Blazers',
    footwear: 'Calzado / Botas / Tenis',
    accessories: 'Accesorios / Mochilas / Joyas',
    intimates: 'Ropa Interior / Brasieres'
  };

  // Enriches any garment's fitFeedback with Bra/Underwear guidance, What to Avoid, and Wardrobe Combinations
  const getCompleteGarmentFit = (garment) => {
    const computedFallback = generateFallbackClothingFitFeedback({
      name: garment?.name || '',
      category: garment?.category || 'tops',
      color: garment?.color || 'Neutro',
      tags: garment?.tags || [],
      isWornOnBody: Boolean(garment?.image),
      bodyTypeProfile,
      existingWardrobe: safeWardrobe
    });
    const stored = garment?.fitFeedback;
    if (!stored) return computedFallback;
    return {
      ...computedFallback,
      ...stored,
      stylingImprovements: stored.stylingImprovements?.length > 0 ? stored.stylingImprovements : computedFallback.stylingImprovements,
      whatToAvoid: stored.whatToAvoid?.length > 0 ? stored.whatToAvoid : computedFallback.whatToAvoid,
      underwearAndBraGuide: {
        recommendedBra: stored.underwearAndBraGuide?.recommendedBra || computedFallback.underwearAndBraGuide.recommendedBra,
        braToAvoid: stored.underwearAndBraGuide?.braToAvoid || computedFallback.underwearAndBraGuide.braToAvoid,
        ownedMatches: stored.underwearAndBraGuide?.ownedMatches?.length > 0
          ? stored.underwearAndBraGuide.ownedMatches
          : computedFallback.underwearAndBraGuide.ownedMatches,
        suggestedBuyIfMissing: stored.underwearAndBraGuide?.suggestedBuyIfMissing || computedFallback.underwearAndBraGuide.suggestedBuyIfMissing
      },
      hairstyleGuide: {
        recommendedHairstyle: stored.hairstyleGuide?.recommendedHairstyle || computedFallback.hairstyleGuide.recommendedHairstyle,
        hairstyleToAvoid: stored.hairstyleGuide?.hairstyleToAvoid || computedFallback.hairstyleGuide.hairstyleToAvoid,
        hairAccessoriesTip: stored.hairstyleGuide?.hairAccessoriesTip || computedFallback.hairstyleGuide.hairAccessoriesTip
      },
      wardrobeCombinations: {
        fromOwnedWardrobe: stored.wardrobeCombinations?.fromOwnedWardrobe?.length > 0
          ? stored.wardrobeCombinations.fromOwnedWardrobe
          : computedFallback.wardrobeCombinations.fromOwnedWardrobe,
        suggestedPurchaseToPair: stored.wardrobeCombinations?.suggestedPurchaseToPair || computedFallback.wardrobeCombinations.suggestedPurchaseToPair
      }
    };
  };

  const handleAskCopilotAboutClothing = (subjectLabel) => {
    const promptText = `Tengo esta prenda u outfit: "${subjectLabel}". ¿Qué brasier/ropa interior me recomiendas usar y cuál evitar, qué peinado me quedaría mejor según el cuello/escote, con qué ropa de mi armario actual puedo combinarla, cómo mejorar su uso y qué evitar cuando la use?`;
    if (setCopilotInitialPrompt) {
      setCopilotInitialPrompt(promptText);
    }
    if (setActiveModule) {
      setActiveModule('copilot');
    }
  };

  const careAlerts = [
    {
      id: 1,
      title: "Cuidado de Estampados Vinilos (Geek/Anime)",
      desc: "Evita rociar loción o perfume directamente sobre estampados. Plancha siempre al revés a temperatura baja para prevenir cuarteaduras.",
      type: "warning"
    },
    {
      id: 2,
      title: "Limpieza de Gorros y Donas de Satén",
      desc: "Lava a mano con agua fría y champú suave. No exprimas con fuerza para evitar fracturar la fibra brillosa.",
      type: "info"
    },
    {
      id: 3,
      title: "Leggings de Compresión Gruesos",
      desc: "Lava sin suavizante de telas para mantener la elasticidad y la transpirabilidad de las fibras de poliéster/spandex.",
      type: "info"
    }
  ];

  // Predefined Look Definitions (based on name mapping)
  const predefinedLooks = [
    {
      id: 'look-geek-chic',
      name: 'Look Geek Chic Estructurado',
      description: 'Playera anime fajada en pantalón cargo negro + Blazer oscuro estructurado + Tenis blancos limpios + Lentes de pasta gruesa.',
      items: [
        { name: 'Playera de Evangelion Eva-01', category: 'tops' },
        { name: 'Pantalón Cargo Tiro Alto', category: 'bottoms' },
        { name: 'Blazer Estructurado Joya', category: 'outerwear' },
        { name: 'Tenis Blancos Limpios', category: 'footwear' },
        { name: 'Mochila Reforzada Doble Laptop', category: 'accessories' }
      ]
    },
    {
      id: 'look-confort',
      name: 'Look Confort & Silueta',
      description: 'Leggings de compresión gruesos + Sudadera/Hoodie holgada + Botas de piel + Scrunchie de satén.',
      items: [
        { name: 'Leggings de Compresión Gruesos', category: 'bottoms' },
        { name: 'Sudadera Oversize Gris con Forro Satén', category: 'outerwear' },
        { name: 'Botas de Piel', category: 'footwear' },
        { name: 'Scrunchie de Satén', category: 'accessories' }
      ]
    }
  ];

  // AI Image analysis handler (works with Gemini Vision or smart local stylist fallback)
  const runAiAnalysis = async (base64, mimeType) => {
    setIsAnalyzing(true);
    try {
      const result = await analyzeClothingImage(base64, mimeType, geminiApiKey, {
        bodyTypeProfile,
        existingWardrobe: safeWardrobe
      });
      if (result.name) setGName(result.name);
      if (result.category) setGCategory(result.category);
      if (result.color) setGColor(result.color);
      if (result.tags?.length > 0) setGTags(result.tags.join(', '));
      if (result.fitFeedback) setGFitFeedback(result.fitFeedback);
      showToast(
        'success',
        result.fitFeedback?.isWornOnBody ? '🪞 Prenda Puesta Analizada' : '✨ Prenda Analizada con IA',
        `Diagnóstico: ${result.fitFeedback?.verdictTitle || result.name}`
      );
    } catch (err) {
      console.error('AI analysis error:', err);
      const fallback = generateFallbackClothingFitFeedback({
        name: gName || 'Prenda Analizada',
        category: gCategory,
        color: gColor || 'Neutro',
        tags: gTags ? gTags.split(',').map(t => t.trim()) : [],
        isWornOnBody: true,
        bodyTypeProfile,
        existingWardrobe: safeWardrobe
      });
      setGFitFeedback(fallback);
      showToast('info', 'Diagnóstico de Silueta Listo', 'Se generó guía de brasier, qué evitar, combinaciones y ajuste.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      showToast('info', 'Procesando Foto', 'Comprimiendo y evaluando cómo luce la prenda...');
      const { dataUrl, base64, mimeType } = await compressImage(file);
      setGImage(dataUrl);
      await runAiAnalysis(base64, mimeType);
    } catch (err) {
      console.error('Image compression error:', err);
      showToast('error', 'Error de Imagen', err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleReanalyze = async () => {
    if (!gImage) {
      const fallback = generateFallbackClothingFitFeedback({
        name: gName || 'Prenda en Revisión',
        category: gCategory,
        color: gColor || 'Neutro',
        tags: gTags ? gTags.split(',').map(t => t.trim()) : [],
        isWornOnBody: false,
        bodyTypeProfile,
        existingWardrobe: safeWardrobe
      });
      setGFitFeedback(fallback);
      showToast('success', 'Diagnóstico Generado', 'Revisa el análisis de brasier, qué evitar y cómo usarla.');
      return;
    }
    const base64 = gImage.split(',')[1];
    const mimeType = gImage.split(';')[0].replace('data:', '') || 'image/jpeg';
    await runAiAnalysis(base64, mimeType);
  };

  const handleUploadWornPhotoForExistingGarment = async (garment, e) => {
    const file = e.target.files?.[0];
    if (!file || !garment) return;

    setIsAnalyzingExistingFit(true);
    try {
      showToast('info', 'Analizando Prenda Puesta', `Evaluando cómo te queda "${garment.name}" según tu tipo de cuerpo...`);
      const { dataUrl, base64, mimeType } = await compressImage(file);
      let fitFeedback = null;

      try {
        const aiResult = await analyzeClothingImage(base64, mimeType, geminiApiKey, {
          bodyTypeProfile,
          existingWardrobe: safeWardrobe
        });
        fitFeedback = aiResult.fitFeedback;
      } catch (aiErr) {
        console.warn('Using fallback fit critique for existing garment:', aiErr.message);
        fitFeedback = generateFallbackClothingFitFeedback({
          name: garment.name,
          category: garment.category,
          color: garment.color,
          tags: garment.tags,
          isWornOnBody: true,
          bodyTypeProfile,
          existingWardrobe: safeWardrobe
        });
      }

      setWardrobe(prev => (Array.isArray(prev) ? prev : []).map(item => {
        if (item && item.id === garment.id) {
          return {
            ...item,
            image: dataUrl,
            fitFeedback
          };
        }
        return item;
      }));

      setActiveFitModalGarmentId(garment.id);
      showToast('success', '🪞 Retroalimentación Lista', `${fitFeedback?.verdictTitle || 'Evaluación completada'} (${fitFeedback?.overallFitScore || 8.5}/10).`);
    } catch (err) {
      console.error('Error evaluating worn photo:', err);
      showToast('error', 'Error al Evaluar Foto', err.message);
    } finally {
      setIsAnalyzingExistingFit(false);
      e.target.value = '';
    }
  };

  const handleUpdateExistingGarmentVerdict = (garmentId, newVerdict) => {
    const titles = {
      keep: 'Conservar: Favorece tu silueta',
      tailor_or_style: 'Conservar si la estilizas / ajustas',
      donate_or_discard: 'Candidata a depurar (donar o tirar)'
    };
    setWardrobe(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === garmentId) {
        const baseFeedback = getCompleteGarmentFit(item);
        return {
          ...item,
          fitFeedback: {
            ...baseFeedback,
            keepVerdict: newVerdict,
            verdictTitle: titles[newVerdict] || baseFeedback.verdictTitle
          }
        };
      }
      return item;
    }));
    showToast('info', 'Veredicto Actualizado', `Se marcó como: "${titles[newVerdict]}".`);
  };

  const executeSaveGarment = (trimmedName) => {
    const tagsArr = gTags.split(',').map(t => t.trim()).filter(t => t.length > 0);
    const finalFitFeedback = gFitFeedback || generateFallbackClothingFitFeedback({
      name: trimmedName,
      category: gCategory,
      color: gColor || 'Varios',
      tags: tagsArr,
      isWornOnBody: Boolean(gImage),
      bodyTypeProfile,
      existingWardrobe: safeWardrobe
    });

    const newGarment = {
      id: Date.now().toString(),
      name: trimmedName,
      category: gCategory,
      isClean: true,
      color: gColor || 'Varios',
      tags: tagsArr,
      image: gImage || null,
      fitFeedback: finalFitFeedback
    };

    setWardrobe([...wardrobe, newGarment]);
    setGName('');
    setGColor('');
    setGTags('');
    setGImage('');
    setGFitFeedback(null);
    setIsAddingGarment(false);
    setSimilarPrompt(null);
    showToast('success', 'Prenda Registrada', `Se añadió "${trimmedName}" con su diagnóstico de silueta.`);
  };

  const handleAddGarment = (e) => {
    e.preventDefault();
    const trimmedName = gName.trim();
    if (!trimmedName) return;

    // Scan for duplicate/similar garments before adding manually
    const similar = findSimilarity(trimmedName, wardrobe, 'name');
    if (similar) {
      setSimilarPrompt({
        kind: 'garment',
        description: 'Detectamos una prenda similar en tu armario:',
        existingLabel: 'Prenda ya registrada',
        existingName: similar.name || '',
        existingMeta: `${similar.color || ''} ${categories[similar.category] ? `• ${categories[similar.category]}` : ''}`.trim(),
        newLabel: 'Nueva prenda',
        newName: trimmedName,
        newMeta: `${gColor || 'Varios'} • ${categories[gCategory] || gCategory}`
      });
      return;
    }

    executeSaveGarment(trimmedName);
  };

  const handleToggleClean = (id) => {
    setWardrobe(prev => (Array.isArray(prev) ? prev : []).map(item => {
      if (item && item.id === id) {
        const nextState = !item.isClean;
        showToast(
          'info', 
          nextState ? 'Prenda Limpia' : 'En Lavandería', 
          `"${item.name || 'Prenda'}" cambió de estado.`
        );
        return { ...item, isClean: nextState };
      }
      return item;
    }));
  };

  const handleDeleteGarment = (id, name) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar la prenda "${name || 'esta prenda'}" de tu armario?`)) {
      return;
    }
    setWardrobe(prev => (Array.isArray(prev) ? prev : []).filter(item => item && item.id !== id));
    showToast('warning', 'Prenda Eliminada', `Se retiró "${name || 'Prenda'}" de tu inventario.`);
  };

  const executeSaveOutfit = (trimmedOutfitName) => {
    const newOutfit = {
      id: Date.now().toString(),
      name: trimmedOutfitName,
      garmentIds: [...selectedGarments]
    };

    setCustomOutfits(prev => [...(Array.isArray(prev) ? prev : []), newOutfit]);
    setOutfitName('');
    setSelectedGarments([]);
    setIsAddingOutfit(false);
    setSimilarPrompt(null);
    showToast('success', 'Outfit Creado', `Se guardó tu combinación "${trimmedOutfitName}"`);
  };

  // Add custom outfit
  const handleAddOutfit = (e) => {
    e.preventDefault();
    const trimmedOutfitName = outfitName.trim();
    if (!trimmedOutfitName || selectedGarments.length === 0) return;

    // Scan for duplicate/similar outfits before adding manually
    const similar = findSimilarity(trimmedOutfitName, customOutfits, 'name');
    if (similar) {
      setSimilarPrompt({
        kind: 'outfit',
        description: 'Ya tienes un outfit guardado con un nombre similar:',
        existingLabel: 'Outfit guardado',
        existingName: similar.name || '',
        existingMeta: `${(similar.garmentIds || []).length} prendas`,
        newLabel: 'Nuevo outfit',
        newName: trimmedOutfitName,
        newMeta: `${selectedGarments.length} prendas`
      });
      return;
    }

    executeSaveOutfit(trimmedOutfitName);
  };

  const handleDeleteOutfit = (id, name) => {
    if (!window.confirm(`¿Estás seguro de que deseas eliminar el outfit "${name || 'este outfit'}"?`)) {
      return;
    }
    setCustomOutfits(prev => (Array.isArray(prev) ? prev : []).filter(o => o && o.id !== id));
    showToast('warning', 'Outfit Eliminado', `Se eliminó la combinación "${name || 'Outfit'}"`);
  };

  const handleSelectGarmentForOutfit = (id) => {
    if (selectedGarments.includes(id)) {
      setSelectedGarments(selectedGarments.filter(gid => gid !== id));
    } else {
      setSelectedGarments([...selectedGarments, id]);
    }
  };

  // AI Stylist Handlers
  const handleGenerateOutfit = async (overrideOccasion) => {
    const occasionToUse = overrideOccasion || customOccasion.trim() || selectedOccasionPreset;
    if (!occasionToUse) {
      showToast('warning', 'Ocasión Requerida', 'Elige o describe el tipo de reunión o evento.');
      return;
    }

    if (cleanGarments.length === 0) {
      showToast('error', 'Sin Ropa Limpia', 'No tienes prendas marcadas como limpias actualmente en tu armario.');
      return;
    }

    setIsGeneratingOutfit(true);
    try {
      showToast('info', 'Consultando a tu Estilista IA', `Diseñando look para "${occasionToUse}"...`);
      const result = await recommendOutfitForOccasion(cleanGarments, occasionToUse, geminiApiKey);
      setRecommendedOutfit(result);
      showToast('success', '¡Outfit Armado!', `Se diseñó "${result.outfitName}" con tus prendas limpias.`);
    } catch (err) {
      console.error('Stylist error:', err);
      showToast('error', 'Error del Estilista', err.message);
    } finally {
      setIsGeneratingOutfit(false);
    }
  };

  const handleSaveRecommendedOutfit = () => {
    if (!recommendedOutfit || !recommendedOutfit.selectedGarmentIds?.length) return;
    const newOutfit = {
      id: Date.now().toString(),
      name: recommendedOutfit.outfitName || 'Outfit Recomendado',
      occasion: customOccasion.trim() || selectedOccasionPreset || 'Casual',
      garmentIds: Array.isArray(recommendedOutfit.selectedGarmentIds) ? [...recommendedOutfit.selectedGarmentIds] : [],
      isFavorite: true,
      notes: recommendedOutfit.styleRationale || ''
    };
    setCustomOutfits(prev => [...(Array.isArray(prev) ? prev : []), newOutfit]);
    showToast('success', '❤️ Outfit Favorito Guardado', `"${recommendedOutfit.outfitName}" se guardó en tus Outfits Favoritos.`);
  };

  const handleToggleFavoriteOutfit = (outfitId) => {
    setCustomOutfits(prev =>
      (Array.isArray(prev) ? prev : []).map(o => {
        if (o && o.id === outfitId) {
          const nextFav = !o.isFavorite;
          showToast(
            'info',
            nextFav ? '❤️ Añadido a Favoritos' : 'Quitado de Favoritos',
            `"${o.name}" ${nextFav ? 'se marcó como outfit favorito.' : 'ya no está en favoritos.'}`
          );
          return { ...o, isFavorite: nextFav };
        }
        return o;
      })
    );
  };

  // Helper to match a separated outfit element with existing wardrobe items
  const findMatchingExistingGarment = (elName, explicitId) => {
    if (explicitId) {
      const exact = safeWardrobe.find(g => g && String(g.id) === String(explicitId));
      if (exact) return exact;
    }
    if (!elName) return null;
    return findSimilarity(elName, safeWardrobe, 'name');
  };

  const enrichDetectedElementsWithWardrobeMatch = (elements = []) => {
    return (Array.isArray(elements) ? elements : []).map((el, idx) => {
      const matched = findMatchingExistingGarment(el.name, el.matchedGarmentId);
      return {
        ...el,
        id: el.id || `el-${Date.now()}-${idx}`,
        includeInSave: el.includeInSave !== false,
        matchedGarmentId: matched ? matched.id : null,
        linkMode: matched ? 'existing' : 'create_new'
      };
    });
  };

  const runOutfitPhotoAnalysis = async (base64, mimeType) => {
    setIsAnalyzingOutfitPhoto(true);
    try {
      const result = await analyzeOutfitImage(base64, mimeType, geminiApiKey, {
        bodyTypeProfile,
        userNotes: outfitPhotoNotes,
        existingWardrobe: safeWardrobe
      });
      setOutfitPhotoAnalysis({
        ...result,
        detectedElements: enrichDetectedElementsWithWardrobeMatch(result.detectedElements)
      });
      showToast(
        'success',
        '👗 Outfit Analizado y Separado',
        `Se detectaron ${result.detectedElements?.length || 0} elementos y tu retroalimentación está lista.`
      );
    } catch (err) {
      console.warn('Outfit photo analysis fallback:', err.message);
      const fallback = generateFallbackOutfitPhotoAnalysis({
        outfitName: '',
        occasion: 'Smart Casual / Favorito',
        userNotes: outfitPhotoNotes,
        bodyTypeProfile
      });
      setOutfitPhotoAnalysis({
        ...fallback,
        detectedElements: enrichDetectedElementsWithWardrobeMatch(fallback.detectedElements)
      });
      showToast(
        'info',
        'Retroalimentación de Outfit Lista',
        'Revisa la evaluación de tu look y las prendas separadas (puedes editarlas antes de guardar).'
      );
    } finally {
      setIsAnalyzingOutfitPhoto(false);
    }
  };

  const handleOutfitPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      showToast('info', 'Procesando Foto de Outfit', 'Analizando el look completo y separando cada prenda...');
      const { dataUrl, base64, mimeType } = await compressImage(file);
      setOutfitPhotoImage(dataUrl);
      await runOutfitPhotoAnalysis(base64, mimeType);
    } catch (err) {
      console.error('Error uploading outfit photo:', err);
      showToast('error', 'Error de Imagen', err.message);
    } finally {
      e.target.value = '';
    }
  };

  const handleReanalyzeOutfitPhoto = async () => {
    if (!outfitPhotoImage) {
      const fallback = generateFallbackOutfitPhotoAnalysis({
        outfitName: outfitPhotoAnalysis?.outfitName || '',
        occasion: outfitPhotoAnalysis?.occasion || 'Smart Casual / Favorito',
        userNotes: outfitPhotoNotes,
        bodyTypeProfile
      });
      setOutfitPhotoAnalysis({
        ...fallback,
        detectedElements: enrichDetectedElementsWithWardrobeMatch(fallback.detectedElements)
      });
      showToast('success', 'Análisis Actualizado', 'Se actualizaron la retroalimentación y los elementos separados.');
      return;
    }
    const base64 = outfitPhotoImage.split(',')[1];
    const mimeType = outfitPhotoImage.split(';')[0].replace('data:', '') || 'image/jpeg';
    await runOutfitPhotoAnalysis(base64, mimeType);
  };

  const handleUpdateDetectedElement = (elId, patch) => {
    if (!outfitPhotoAnalysis) return;
    setOutfitPhotoAnalysis(prev => {
      if (!prev) return prev;
      const updatedElements = (prev.detectedElements || []).map(el => {
        if (el.id !== elId) return el;
        const nextEl = { ...el, ...patch };
        if (patch.name !== undefined) {
          const matched = findMatchingExistingGarment(patch.name, null);
          nextEl.matchedGarmentId = matched ? matched.id : null;
          if (!matched && nextEl.linkMode === 'existing') {
            nextEl.linkMode = 'create_new';
          }
        }
        return nextEl;
      });
      return { ...prev, detectedElements: updatedElements };
    });
  };

  const handleAddManualDetectedElement = () => {
    const cleanName = newElementDraftName.trim();
    if (!cleanName || !outfitPhotoAnalysis) return;
    const matched = findMatchingExistingGarment(cleanName, null);
    const newEl = {
      id: `el-manual-${Date.now()}`,
      name: cleanName,
      category: newElementDraftCategory,
      color: newElementDraftColor.trim() || 'Coordinado',
      tags: ['outfit favorito'],
      roleInOutfit: 'Elemento agregado a la combinación.',
      includeInSave: true,
      matchedGarmentId: matched ? matched.id : null,
      linkMode: matched ? 'existing' : 'create_new'
    };
    setOutfitPhotoAnalysis(prev => ({
      ...prev,
      detectedElements: [...(prev?.detectedElements || []), newEl]
    }));
    setNewElementDraftName('');
    setNewElementDraftColor('');
  };

  const handleSaveAnalyzedOutfitAsFavorite = () => {
    if (!outfitPhotoAnalysis) return;

    const elementsToProcess = (outfitPhotoAnalysis.detectedElements || []).filter(
      el => el.includeInSave && String(el.name || '').trim()
    );

    if (elementsToProcess.length === 0) {
      showToast('warning', 'Selecciona al menos una prenda', 'Marca al menos un elemento del outfit para guardarlo.');
      return;
    }

    const newGarmentsToCreate = [];
    const finalGarmentIds = [];

    elementsToProcess.forEach((el, idx) => {
      const existingMatch =
        el.linkMode === 'existing' && el.matchedGarmentId
          ? safeWardrobe.find(g => g && String(g.id) === String(el.matchedGarmentId))
          : null;

      if (existingMatch) {
        if (!finalGarmentIds.includes(existingMatch.id)) {
          finalGarmentIds.push(existingMatch.id);
        }
      } else {
        const newGarmentId = `w-outfit-${Date.now()}-${idx}`;
        const baseFit = generateFallbackClothingFitFeedback({
          name: el.name.trim(),
          category: el.category || 'tops',
          color: el.color || 'Coordinado',
          tags: Array.isArray(el.tags) ? el.tags : ['outfit favorito'],
          isWornOnBody: true,
          bodyTypeProfile
        });

        newGarmentsToCreate.push({
          id: newGarmentId,
          name: el.name.trim(),
          category: el.category || 'tops',
          isClean: true,
          color: el.color || 'Coordinado',
          tags: Array.isArray(el.tags) && el.tags.length > 0 ? el.tags : ['outfit favorito'],
          image: null,
          fitFeedback: {
            ...baseFit,
            keepVerdict: 'keep',
            verdictTitle: '✅ Pieza de Outfit Favorito',
            overallFitScore: outfitPhotoAnalysis.feedback?.overallScore || 9.0,
            howItLooks: el.roleInOutfit || baseFit.howItLooks
          }
        });
        finalGarmentIds.push(newGarmentId);
      }
    });

    if (newGarmentsToCreate.length > 0) {
      setWardrobe(prev => [...(Array.isArray(prev) ? prev : []), ...newGarmentsToCreate]);
    }

    const finalOutfitName = String(outfitPhotoAnalysis.outfitName || 'Look Favorito').trim();
    const newFavoriteOutfit = {
      id: `outfit-fav-${Date.now()}`,
      name: finalOutfitName,
      occasion: outfitPhotoAnalysis.occasion || 'Favorito',
      garmentIds: finalGarmentIds,
      isFavorite: true,
      image: outfitPhotoImage || null,
      feedback: outfitPhotoAnalysis.feedback || null,
      notes: outfitPhotoAnalysis.feedback?.overallFeedback || outfitPhotoNotes || '',
      createdAt: new Date().toISOString().split('T')[0]
    };

    setCustomOutfits(prev => [newFavoriteOutfit, ...(Array.isArray(prev) ? prev : [])]);
    setOutfitFilter('favorites');

    // Reset analyzer form
    setOutfitPhotoImage('');
    setOutfitPhotoNotes('');
    setOutfitPhotoAnalysis(null);

    showToast(
      'success',
      '❤️ ¡Guardado en Favoritos y Separado!',
      `Se guardó "${finalOutfitName}" en Favoritos (${newGarmentsToCreate.length} prenda(s) nueva(s) agregada(s) a Mi Armario y ${finalGarmentIds.length - newGarmentsToCreate.length} vinculada(s)).`
    );
  };

  const handleWearOutfit = () => {
    if (!recommendedOutfit || !recommendedOutfit.selectedGarmentIds?.length) return;
    
    const count = recommendedOutfit.selectedGarmentIds.length;
    setWardrobe(prev => (Array.isArray(prev) ? prev : []).map(g => {
      if (g && recommendedOutfit.selectedGarmentIds.includes(g.id)) {
        return { ...g, isClean: false };
      }
      return g;
    }));

    showToast('info', '¡Que tengas excelente reunión!', `${count} prendas del outfit pasaron a "En Lavandería / Sucia".`);
  };

  // Helper to trace look items in current wardrobe
  const resolveLookStatus = (lookItems) => {
    let resolved = [];
    let allAvailable = true;
    let anyDirty = false;

    (Array.isArray(lookItems) ? lookItems : []).forEach(reqItem => {
      if (!reqItem) return;
      const reqName = String(reqItem.name || '').toLowerCase();
      const reqCat = String(reqItem.category || '');
      const reqFirstWord = reqName.split(' ')[0] || '';

      const match = safeWardrobe.find(w => {
        if (!w || !w.name) return false;
        const wName = String(w.name).toLowerCase();
        return wName.includes(reqName) || (w.category === reqCat && reqFirstWord && wName.includes(reqFirstWord));
      });

      if (match) {
        resolved.push({
          required: reqItem.name || 'Prenda',
          found: match.name,
          isClean: !!match.isClean,
          available: true
        });
        if (!match.isClean) anyDirty = true;
      } else {
        resolved.push({
          required: reqItem.name || 'Prenda',
          found: 'No se encontró prenda similar',
          isClean: false,
          available: false
        });
        allAvailable = false;
      }
    });

    return { items: resolved, allAvailable, anyDirty };
  };

  // Filter garments
  const filteredGarments = safeWardrobe.filter(item => {
    if (!item) return false;
    return categoryFilter === 'all' || item.category === categoryFilter;
  });

  return (
    <div className="space-y-6 animate-fade-in">
      
      {/* Top Tabs */}
      <div className="flex flex-wrap border-b border-[#e0a96d]/15 gap-1 sm:gap-2">
        <button
          onClick={() => setActiveTab('closet')}
          className={`py-2.5 px-4 font-outfit text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'closet' 
              ? 'border-[#e0a96d] text-[#e0a96d]' 
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>👚</span>
          <span>Mi Armario ({safeWardrobe.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('stylist')}
          className={`py-2.5 px-4 font-outfit text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'stylist' 
              ? 'border-[#e0a96d] text-[#e0a96d]' 
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5 text-[#e0a96d]" />
          <span>Estilista IA por Ocasión</span>
          <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.2 rounded-full font-mono">
            {cleanGarments.length} limpias
          </span>
        </button>

        <button
          onClick={() => setActiveTab('outfits')}
          className={`py-2.5 px-4 font-outfit text-xs sm:text-sm font-bold border-b-2 transition-all cursor-pointer flex items-center gap-2 ${
            activeTab === 'outfits' 
              ? 'border-[#e0a96d] text-[#e0a96d]' 
              : 'border-transparent text-slate-400 hover:text-slate-200'
          }`}
        >
          <span>👗</span>
          <span>Mis Outfits & Favoritos</span>
          {safeCustomOutfits.filter(o => o.isFavorite).length > 0 && (
            <span className="text-[10px] bg-rose-500/15 text-rose-300 border border-rose-500/30 px-2 py-0.2 rounded-full font-mono flex items-center gap-1">
              <Heart className="w-2.5 h-2.5 fill-rose-400 text-rose-400" />
              <span>{safeCustomOutfits.filter(o => o.isFavorite).length}</span>
            </span>
          )}
        </button>
      </div>

      {/* View: CLOSET INVENTORY */}
      {activeTab === 'closet' && (
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          
          {/* Care Alerts Panel (Left Side on Large Screens) */}
          <div className="lg:col-span-1 space-y-4">
            <div className="bg-[#171a24] border border-[#e0a96d]/15 p-5 rounded-xl">
              <h4 className="text-xs font-bold text-[#e0a96d] uppercase tracking-wider mb-4 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4" /> Alertas de Cuidado Textil
              </h4>
              <div className="space-y-4">
                {careAlerts.map(alert => (
                  <div key={alert.id} className="p-3 bg-[#0b0c10] border border-[#e0a96d]/10 rounded-lg text-xs">
                    <h5 className="font-bold text-[#e0a96d] mb-1">{alert.title}</h5>
                    <p className="text-slate-400 leading-relaxed">{alert.desc}</p>
                  </div>
                ))}
              </div>
            </div>
            
            <div className="space-y-2">
              <button
                onClick={() => setIsAddingGarment(!isAddingGarment)}
                className="w-full btn-rose-gold text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar Prenda</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab('outfits');
                  setIsEvaluatingOutfitPhoto(true);
                }}
                className="w-full bg-[#171a24] hover:bg-[#e0a96d]/15 border border-[#e0a96d]/35 text-[#e0a96d] text-xs font-bold py-2.5 px-4 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-sm"
              >
                <Camera className="w-4 h-4" />
                <span>Evaluar Foto de Outfit Completo</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setTempApiKey(geminiApiKey || '');
                  setShowApiKeyModal(true);
                }}
                className="w-full bg-[#0b0c10] hover:bg-slate-800 border border-[#e0a96d]/20 text-slate-300 text-xs font-semibold py-2 px-3 rounded-xl flex items-center justify-between cursor-pointer transition-all"
              >
                <span className="flex items-center gap-1.5 text-xs text-[#e0a96d]">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>IA Gemini</span>
                </span>
                <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
                  geminiApiKey?.trim()
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}>
                  {geminiApiKey?.trim() ? 'Activa' : 'Configurar'}
                </span>
              </button>
            </div>
          </div>

          {/* Garments Display (Right Side) */}
          <div className="lg:col-span-3 space-y-6">
            
            {/* Quick Stylist Banner */}
            <div className="bg-gradient-to-r from-[#171a24] via-[#1c1f2e] to-[#171a24] border border-[#e0a96d]/20 p-4 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-md">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-[#e0a96d]/10 border border-[#e0a96d]/25 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-[#e0a96d]" />
                </div>
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-slate-100 font-outfit">¿Tienes una reunión hoy?</h4>
                  <p className="text-[11px] text-slate-400">
                    Tienes <span className="text-emerald-400 font-semibold">{cleanGarments.length} prendas limpias</span> listas. Deja que tu Estilista IA arme el conjunto perfecto.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('stylist')}
                className="btn-rose-gold text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer transition-all"
              >
                <Wand2 className="w-3.5 h-3.5" />
                <span>Armar Outfit con IA</span>
              </button>
            </div>

            {/* Body Type & Silhouette Profile Selector */}
            <div className="bg-[#171a24] border border-[#e0a96d]/20 p-3.5 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="text-base">🪞</span>
                <div>
                  <span className="text-xs font-bold text-slate-100 font-outfit block">
                    Mi Tipo de Cuerpo & Objetivo de Silueta (para evaluar prendas puestas)
                  </span>
                  <span className="text-[11px] text-slate-400">
                    Al subir una foto con la prenda puesta, tu asesora evaluará cómo te queda, si favorece tu silueta y si conservarla o tirarla.
                  </span>
                </div>
              </div>

              <select
                value={bodyTypeProfile}
                onChange={(e) => setBodyTypeProfile(e.target.value)}
                className="bg-[#0b0c10] border border-[#e0a96d]/30 rounded-lg py-1.5 px-3 text-slate-200 text-xs font-semibold focus:outline-none cursor-pointer shrink-0 max-w-full sm:max-w-xs"
              >
                {bodyTypeOptions.map(opt => (
                  <option key={opt.id} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            {/* Category selection row */}
            <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-none">
              <button
                onClick={() => setCategoryFilter('all')}
                className={`text-xs font-bold py-1.5 px-4 rounded-full border shrink-0 transition-all cursor-pointer ${
                  categoryFilter === 'all'
                    ? 'bg-[#e0a96d] text-[#0b0c10] border-[#e0a96d]'
                    : 'bg-[#171a24] border-slate-800 text-slate-400 hover:border-slate-700'
                }`}
              >
                Todas
              </button>
              {Object.entries(categories).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setCategoryFilter(key)}
                  className={`text-xs font-bold py-1.5 px-4 rounded-full border shrink-0 transition-all cursor-pointer ${
                    categoryFilter === key
                      ? 'bg-[#e0a96d] text-[#0b0c10] border-[#e0a96d]'
                      : 'bg-[#171a24] border-slate-800 text-slate-400 hover:border-slate-700'
                  }`}
                >
                  {label.split(' / ')[0]}
                </button>
              ))}
            </div>

            {/* Add Garment Form */}
            {isAddingGarment && (
              <form onSubmit={handleAddGarment} className="bg-[#171a24] border border-[#e0a96d]/20 p-5 rounded-xl grid grid-cols-1 md:grid-cols-4 gap-4 animate-fade-in shadow-xl">
                
                {/* Header & AI Quick Switch */}
                <div className="md:col-span-4 flex items-center justify-between pb-2 border-b border-slate-800">
                  <h4 className="text-sm font-bold text-slate-100 font-outfit flex items-center gap-2">
                    <Shirt className="w-4 h-4 text-[#e0a96d]" />
                    <span>Nueva Prenda en el Armario</span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => {
                      setTempApiKey(geminiApiKey || '');
                      setShowApiKeyModal(true);
                    }}
                    className="text-[11px] text-[#e0a96d] hover:underline flex items-center gap-1 cursor-pointer font-semibold"
                  >
                    <Key className="w-3 h-3" />
                    <span>{geminiApiKey?.trim() ? 'API Key configurada' : 'Configurar Gemini API Key'}</span>
                  </button>
                </div>

                {/* Photo Upload & AI Scanner Area */}
                <div className="md:col-span-4 bg-[#0b0c10] border border-[#e0a96d]/15 rounded-xl p-4">
                  {gImage ? (
                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      <div className="relative w-28 h-28 shrink-0 rounded-lg overflow-hidden border border-[#e0a96d]/30 bg-slate-900 shadow-md">
                        <img src={gImage} alt="Vista previa de la prenda" className="w-full h-full object-cover" />
                        <button
                          type="button"
                          onClick={() => setGImage('')}
                          className="absolute top-1 right-1 bg-rose-500/80 hover:bg-rose-600 text-white p-1 rounded-full shadow cursor-pointer transition-colors"
                          title="Eliminar foto"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>

                      <div className="flex-1 text-center sm:text-left space-y-2">
                        {isAnalyzing ? (
                          <div className="space-y-1">
                            <span className="flex items-center gap-2 text-xs font-bold text-[#e0a96d] animate-pulse justify-center sm:justify-start">
                              <Loader2 className="w-4 h-4 animate-spin text-[#e0a96d]" />
                              <span>Gemini está analizando la prenda...</span>
                            </span>
                            <p className="text-[11px] text-slate-400">
                              Detectando silueta, corte, textura, color y etiquetas de estilo.
                            </p>
                          </div>
                        ) : (
                          <div className="space-y-1">
                            <span className="flex items-center gap-1.5 text-xs font-bold text-emerald-400 justify-center sm:justify-start">
                              <Sparkles className="w-3.5 h-3.5" />
                              <span>Foto lista para tu armario</span>
                            </span>
                            <p className="text-[11px] text-slate-400">
                              La foto se guardará en la ficha de la prenda. Puedes pedirle a la IA que re-analice si ajustaste la foto.
                            </p>
                            <div className="flex flex-wrap gap-2 pt-1 justify-center sm:justify-start">
                              <button
                                type="button"
                                onClick={handleReanalyze}
                                disabled={isAnalyzing}
                                className="bg-[#e0a96d]/10 hover:bg-[#e0a96d]/20 border border-[#e0a96d]/30 text-[#e0a96d] text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                              >
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Re-analizar con IA</span>
                              </button>
                              <label className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer transition-colors">
                                <Camera className="w-3.5 h-3.5" />
                                <span>Cambiar foto</span>
                                <input
                                  type="file"
                                  accept="image/*"
                                  capture="environment"
                                  onChange={handleFileChange}
                                  className="hidden"
                                />
                              </label>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="flex flex-col sm:flex-row items-center justify-center gap-4 p-5 border-2 border-dashed border-[#e0a96d]/25 hover:border-[#e0a96d] hover:bg-[#e0a96d]/5 rounded-xl cursor-pointer transition-all group">
                        <div className="p-3.5 bg-[#e0a96d]/10 text-[#e0a96d] rounded-full group-hover:scale-110 transition-transform">
                          <Camera className="w-6 h-6" />
                        </div>
                        <div className="text-center sm:text-left">
                          <div className="flex flex-wrap items-center gap-2 justify-center sm:justify-start">
                            <span className="text-xs font-bold text-slate-100">
                              Subir foto con la prenda puesta (o sola)
                            </span>
                            <span className="bg-[#e0a96d]/10 text-[#e0a96d] text-[10px] px-2 py-0.5 rounded-full font-bold border border-[#e0a96d]/20 flex items-center gap-1">
                              <Sparkles className="w-3 h-3" /> Retro de Silueta & Autollenado IA
                            </span>
                          </div>
                          <span className="block text-[11px] text-slate-400 mt-1">
                            Sube una foto frente al espejo con la prenda puesta para recibir retro de cómo se te ve, si queda con tu tipo de cuerpo y si deberías conservarla o tirarla.
                          </span>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileChange}
                          className="hidden"
                        />
                      </label>
                      
                      {!geminiApiKey && (
                        <div className="flex items-center justify-between text-[11px] text-amber-400/90 bg-amber-500/10 border border-amber-500/20 px-3 py-1.5 rounded-lg mt-3">
                          <span>Para autollenar automáticamente necesitas ingresar tu Gemini API Key (gratis).</span>
                          <button
                            type="button"
                            onClick={() => {
                              setTempApiKey('');
                              setShowApiKeyModal(true);
                            }}
                            className="text-[#e0a96d] hover:underline font-bold ml-2 shrink-0 cursor-pointer"
                          >
                            Configurar clave &rarr;
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Nombre de la Prenda</label>
                  <input
                    type="text"
                    placeholder="Ej. Sudadera Oversize con Satén"
                    value={gName}
                    onChange={(e) => setGName(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                    required
                  />
                  {(() => {
                    const sim = findSimilarity(gName, wardrobe, 'name');
                    if (!sim) return null;
                    return (
                      <div className="mt-1.5 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-1.5 animate-fade-in">
                        <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
                        <span>
                          Probablemente ya existe: <strong>"{sim.name}"</strong> ({sim.color || ''} {categories[sim.category] || sim.category}).
                        </span>
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Categoría</label>
                  <select
                    value={gCategory}
                    onChange={(e) => setGCategory(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none"
                  >
                    {Object.entries(categories).map(([key, val]) => (
                      <option key={key} value={key}>{val}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Color / Tono</label>
                  <input
                    type="text"
                    placeholder="Ej. Gris Jaspeado"
                    value={gColor}
                    onChange={(e) => setGColor(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-xs font-semibold text-slate-400 mb-1">Etiquetas (separadas por comas)</label>
                  <input
                    type="text"
                    placeholder="Ej. anime, algodón, holgado"
                    value={gTags}
                    onChange={(e) => setGTags(e.target.value)}
                    className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                  />
                </div>
                <div className="flex gap-2 items-end justify-end md:col-span-1">
                  <button
                    type="button"
                    onClick={handleReanalyze}
                    disabled={isAnalyzing}
                    className="w-full bg-[#0b0c10] hover:bg-[#e0a96d]/10 border border-[#e0a96d]/30 text-[#e0a96d] text-xs font-bold py-2 px-3 rounded-lg cursor-pointer transition-colors flex items-center justify-center gap-1.5"
                    title="Generar o actualizar diagnóstico de cómo te queda y si conservarla o tirarla"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Evaluar Silueta</span>
                  </button>
                </div>

                {/* Personal Stylist Fit & Body-Type Feedback Card inside Add Form */}
                {gFitFeedback && (
                  <div className="md:col-span-4 bg-[#0b0c10] border border-[#e0a96d]/35 rounded-xl p-4 space-y-3 animate-fade-in">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-base">🪞</span>
                        <div>
                          <span className="text-xs font-extrabold text-[#e0a96d] font-outfit block">
                            Retroalimentación de Imagen: ¿Cómo se te ve, qué brasier usar y qué evitar?
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {gFitFeedback.isWornOnBody ? '✨ Prenda puesta detectada en foto' : '👚 Evaluación de corte y silueta'} • Score: <strong className="text-slate-200">{gFitFeedback.overallFitScore}/10</strong>
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap">
                        {[
                          { id: 'keep', label: '✅ Conservar', style: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
                          { id: 'tailor_or_style', label: '✂️ Ajustar / Estilizar', style: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
                          { id: 'donate_or_discard', label: '🗑️ Tirar / Donar', style: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
                        ].map(v => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setGFitFeedback({ ...gFitFeedback, keepVerdict: v.id })}
                            className={`px-2.5 py-1 rounded-full text-[10px] font-bold border cursor-pointer transition-all ${
                              gFitFeedback.keepVerdict === v.id
                                ? `${v.style} ring-1 ring-[#e0a96d]`
                                : 'bg-[#171a24] text-slate-400 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      <div className="bg-[#171a24] p-3 rounded-xl border border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold text-[#e0a96d] uppercase tracking-wider block">
                          👗 ¿Cómo se te ve puesta?
                        </span>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{gFitFeedback.howItLooks}</p>
                      </div>

                      <div className="bg-[#171a24] p-3 rounded-xl border border-slate-800 space-y-1">
                        <span className="text-[10px] font-bold text-sky-300 uppercase tracking-wider block">
                          ⏳ ¿Queda con tu tipo de cuerpo?
                        </span>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{gFitFeedback.bodyTypeMatch}</p>
                      </div>

                      <div className="bg-[#171a24] p-3 rounded-xl border border-slate-800 space-y-1">
                        <span className={`text-[10px] font-bold uppercase tracking-wider block ${
                          gFitFeedback.keepVerdict === 'donate_or_discard' ? 'text-rose-400' :
                          gFitFeedback.keepVerdict === 'tailor_or_style' ? 'text-amber-400' : 'text-emerald-400'
                        }`}>
                          ⚖️ Veredicto: ¿Conservar o Tirar?
                        </span>
                        <p className="text-[11px] text-slate-300 leading-relaxed">{gFitFeedback.keepOrDiscardReason}</p>
                      </div>
                    </div>

                    {/* Bra & Underwear Guide inside Add Form */}
                    {gFitFeedback.underwearAndBraGuide?.recommendedBra && (
                      <div className="bg-[#171a24] p-3.5 rounded-xl border border-pink-500/25 space-y-2">
                        <span className="text-[11px] font-extrabold text-pink-300 uppercase tracking-wider flex items-center gap-1.5">
                          <span>👙</span>
                          <span>Guía de Brasier & Ropa Interior (Qué usar vs. Qué evitar)</span>
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                          <div className="bg-[#0b0c10] p-2.5 rounded-lg border border-emerald-500/25">
                            <strong className="text-emerald-300 block mb-0.5">✅ Brasier / Interior recomendado:</strong>
                            <span className="text-slate-300">{gFitFeedback.underwearAndBraGuide.recommendedBra}</span>
                          </div>
                          {gFitFeedback.underwearAndBraGuide.braToAvoid && (
                            <div className="bg-[#0b0c10] p-2.5 rounded-lg border border-rose-500/25">
                              <strong className="text-rose-300 block mb-0.5">🚫 Qué Brasier / Interior EVITAR:</strong>
                              <span className="text-slate-300">{gFitFeedback.underwearAndBraGuide.braToAvoid}</span>
                            </div>
                          )}
                        </div>
                        {gFitFeedback.underwearAndBraGuide.suggestedBuyIfMissing && (
                          <p className="text-[10px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg">
                            <strong>🛒 Sugerencia si no lo tienes:</strong> {gFitFeedback.underwearAndBraGuide.suggestedBuyIfMissing}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Hairstyle Guide inside Add Form */}
                    {gFitFeedback.hairstyleGuide?.recommendedHairstyle && (
                      <div className="bg-[#171a24] p-3.5 rounded-xl border border-violet-500/25 space-y-2">
                        <span className="text-[11px] font-extrabold text-violet-300 uppercase tracking-wider flex items-center gap-1.5">
                          <span>💇‍♀️</span>
                          <span>Peinado Recomendado & Qué Peinado Evitar</span>
                        </span>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 text-[11px]">
                          <div className="bg-[#0b0c10] p-2.5 rounded-lg border border-violet-500/25">
                            <strong className="text-violet-300 block mb-0.5">💇‍♀️ Peinado ideal para esta prenda:</strong>
                            <span className="text-slate-300">{gFitFeedback.hairstyleGuide.recommendedHairstyle}</span>
                          </div>
                          {gFitFeedback.hairstyleGuide.hairstyleToAvoid && (
                            <div className="bg-[#0b0c10] p-2.5 rounded-lg border border-rose-500/25">
                              <strong className="text-rose-300 block mb-0.5">🚫 Peinado a evitar:</strong>
                              <span className="text-slate-300">{gFitFeedback.hairstyleGuide.hairstyleToAvoid}</span>
                            </div>
                          )}
                        </div>
                        {gFitFeedback.hairstyleGuide.hairAccessoriesTip && (
                          <p className="text-[10px] text-violet-200/90 bg-violet-500/10 border border-violet-500/20 px-2.5 py-1.5 rounded-lg">
                            <strong>🎀 Accesorio capilar:</strong> {gFitFeedback.hairstyleGuide.hairAccessoriesTip}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Combinations with Owned Wardrobe & Improvements vs What to Avoid */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                      {gFitFeedback.stylingImprovements?.length > 0 && (
                        <div className="bg-[#171a24]/90 p-3 rounded-xl border border-emerald-500/20 space-y-1">
                          <strong className="text-emerald-300 block">💡 Cómo mejorar el uso de esta prenda:</strong>
                          <ul className="list-disc list-inside text-slate-300 space-y-1">
                            {gFitFeedback.stylingImprovements.map((tip, idx) => (
                              <li key={idx}>{tip}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {gFitFeedback.whatToAvoid?.length > 0 && (
                        <div className="bg-[#171a24]/90 p-3 rounded-xl border border-rose-500/25 space-y-1">
                          <strong className="text-rose-300 block">🚫 Qué EVITAR cuando uses esta prenda:</strong>
                          <ul className="list-disc list-inside text-slate-300 space-y-1">
                            {gFitFeedback.whatToAvoid.map((avoid, idx) => (
                              <li key={idx}>{avoid.replace(/^🚫\s*/, '')}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {gFitFeedback.wardrobeCombinations?.fromOwnedWardrobe?.length > 0 && (
                      <div className="bg-[#171a24]/80 px-3 py-2.5 rounded-xl border border-[#e0a96d]/25 text-[11px] text-slate-300 space-y-1">
                        <strong className="text-[#e0a96d] block">👚 Con qué prendas de TU ARMARIO puedes usarla:</strong>
                        <ul className="list-disc list-inside space-y-0.5">
                          {gFitFeedback.wardrobeCombinations.fromOwnedWardrobe.map((combo, idx) => (
                            <li key={idx}>{combo}</li>
                          ))}
                        </ul>
                        {gFitFeedback.wardrobeCombinations.suggestedPurchaseToPair && (
                          <p className="text-[10px] text-slate-400 pt-1 border-t border-slate-800/80">
                            <strong className="text-amber-300">✨ Si compras algo para combinarla:</strong> {gFitFeedback.wardrobeCombinations.suggestedPurchaseToPair}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex gap-2 items-end justify-end md:col-span-4 pt-2 border-t border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAddingGarment(false);
                      setGImage('');
                      setGFitFeedback(null);
                    }}
                    className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-colors"
                  >
                    {gFitFeedback?.keepVerdict === 'donate_or_discard' ? '🗑️ Descartar / No guardar en mi armario' : 'Cancelar'}
                  </button>
                  <button
                    type="submit"
                    disabled={isAnalyzing}
                    className="btn-rose-gold text-xs font-bold py-2 px-5 rounded-lg cursor-pointer transition-colors flex items-center gap-1.5"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Analizando...</span>
                      </>
                    ) : (
                      <span>Guardar en mi Armario</span>
                    )}
                  </button>
                </div>
              </form>
            )}

            {/* Garments Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredGarments.length === 0 ? (
                <div className="col-span-full bg-[#171a24] p-12 text-center rounded-xl border border-slate-800">
                  <Shirt className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                  <p className="text-slate-400 text-sm">No hay prendas registradas en esta sección.</p>
                </div>
              ) : (
                filteredGarments.map(item => {
                  const fit = getCompleteGarmentFit(item);

                  const verdictBadge = fit.keepVerdict === 'donate_or_discard'
                    ? { label: `🗑️ Depurar / Tirar • ${fit.overallFitScore}/10`, cls: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
                    : fit.keepVerdict === 'tailor_or_style'
                    ? { label: `✂️ Ajustar / Estilizar • ${fit.overallFitScore}/10`, cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30' }
                    : { label: `✅ Te favorece • ${fit.overallFitScore}/10`, cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' };

                  return (
                    <div key={item.id} className="bg-[#171a24] border border-[#e0a96d]/15 p-4 rounded-xl flex flex-col justify-between shadow-md group">
                      <div>
                        {item.image && (
                          <div
                            onClick={() => setActiveFitModalGarmentId(item.id)}
                            className="w-full h-44 rounded-lg overflow-hidden mb-3 bg-[#0b0c10] relative border border-[#e0a96d]/10 cursor-pointer"
                            title="Ver diagnóstico de cómo te queda"
                          >
                            <img
                              src={item.image}
                              alt={item.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              loading="lazy"
                            />
                            {fit.isWornOnBody && (
                              <span className="absolute bottom-2 left-2 bg-black/75 backdrop-blur-sm text-[#e0a96d] border border-[#e0a96d]/30 text-[9px] font-bold px-2 py-0.5 rounded-full">
                                🪞 Foto puesta
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex justify-between items-start gap-2">
                          <span className="text-[9px] uppercase font-bold text-slate-400 bg-[#0b0c10] px-2 py-0.5 rounded">
                            {categories[item.category]?.split(' / ')[0]}
                          </span>
                          
                          <button
                            onClick={() => handleToggleClean(item.id)}
                            className={`text-[9px] font-bold py-1 px-2.5 rounded-full border transition-all cursor-pointer ${
                              item.isClean 
                                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20 hover:bg-emerald-500/20' 
                                : 'bg-rose-500/10 text-rose-400 border-rose-500/20 hover:bg-rose-500/20'
                            }`}
                          >
                            {item.isClean ? '✓ Limpia' : '🧼 Sucia / Tintor'}
                          </button>
                        </div>

                        <h5 className="font-bold text-sm text-slate-100 font-outfit mt-2">{item.name}</h5>
                        <span className="text-xs text-slate-400 block mt-0.5">Color: {item.color}</span>

                        {/* Stylist Verdict Pill & Bra/Underwear + Avoid Snippet */}
                        <div className="mt-2.5 space-y-1.5">
                          <div className="flex items-center justify-between gap-1.5">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${verdictBadge.cls}`}>
                              {verdictBadge.label}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-2 bg-[#0b0c10]/80 p-2 rounded-lg border border-slate-800/80 leading-relaxed">
                            🪞 {fit.howItLooks}
                          </p>

                          {(item.category === 'tops' || item.category === 'bottoms' || item.category === 'intimates') && fit.underwearAndBraGuide?.recommendedBra && (
                            <div
                              onClick={() => setActiveFitModalGarmentId(item.id)}
                              className="bg-[#0b0c10]/90 hover:bg-[#0b0c10] border border-pink-500/20 rounded-lg p-2 space-y-1 cursor-pointer transition-colors"
                              title="Haz clic para ver guía completa de brasier, con qué combinarla y qué evitar"
                            >
                              <p className="text-[10px] text-pink-200 line-clamp-2 leading-snug">
                                <strong className="text-pink-300">👙 Bra/Interior: </strong>
                                {fit.underwearAndBraGuide.recommendedBra.replace(/^👙\s*/, '')}
                              </p>
                              {fit.underwearAndBraGuide.braToAvoid && (
                                <p className="text-[10px] text-rose-300/90 line-clamp-1 leading-snug">
                                  <strong>🚫 Evita: </strong>
                                  {fit.underwearAndBraGuide.braToAvoid.replace(/^🚫\s*/, '')}
                                </p>
                              )}
                            </div>
                          )}

                          {fit.hairstyleGuide?.recommendedHairstyle && (
                            <p
                              onClick={() => setActiveFitModalGarmentId(item.id)}
                              className="text-[10px] text-violet-200 bg-[#0b0c10]/85 hover:bg-[#0b0c10] px-2 py-1.5 rounded-lg border border-violet-500/20 line-clamp-2 leading-snug cursor-pointer"
                            >
                              <strong className="text-violet-300">💇‍♀️ Peinado: </strong>
                              {fit.hairstyleGuide.recommendedHairstyle.replace(/^💇‍♀️\s*(Peinado ideal:\s*)?/i, '')}
                            </p>
                          )}

                          {fit.wardrobeCombinations?.fromOwnedWardrobe?.[0] && (
                            <p className="text-[10px] text-slate-300 bg-[#0b0c10]/70 px-2 py-1.5 rounded-lg border border-slate-800/80 line-clamp-2 leading-snug">
                              <strong className="text-[#e0a96d]">👚 Con tu armario: </strong>
                              {fit.wardrobeCombinations.fromOwnedWardrobe[0]}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-1">
                        {(Array.isArray(item.tags) ? item.tags : []).map((t, idx) => (
                          <span key={idx} className="text-[9px] text-[#e0a96d] bg-[#e0a96d]/5 px-2 py-0.5 rounded-full border border-[#e0a96d]/10">
                            #{t}
                          </span>
                        ))}
                      </div>

                      <div className="mt-3 pt-2.5 border-t border-slate-800 flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => setActiveFitModalGarmentId(item.id)}
                            className="bg-[#0b0c10] hover:bg-[#e0a96d]/15 text-[#e0a96d] border border-[#e0a96d]/30 text-[10px] font-bold py-1 px-2.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                          >
                            <span>🪞 Ver retro</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleAskCopilotAboutClothing(`${item.name} (${item.color || 'Neutro'})`)}
                            className="bg-[#0b0c10] hover:bg-violet-500/15 text-violet-300 border border-violet-500/30 text-[10px] font-bold py-1 px-2.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                            title="Consultar en Copilot IA qué bra, peinado y combinación usar"
                          >
                            <Sparkles className="w-2.5 h-2.5" />
                            <span>Copilot IA</span>
                          </button>

                          <label className="bg-[#0b0c10] hover:bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-semibold py-1 px-2.5 rounded-lg flex items-center gap-1 cursor-pointer transition-colors">
                            <Camera className="w-3 h-3 text-[#e0a96d]" />
                            <span>{item.image ? 'Cambiar foto puesta' : 'Subir foto puesta'}</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => handleUploadWornPhotoForExistingGarment(item, e)}
                              className="hidden"
                            />
                          </label>
                        </div>

                        <button
                          onClick={() => handleDeleteGarment(item.id, item.name)}
                          className="text-slate-500 hover:text-rose-400 p-1.5 rounded hover:bg-rose-500/10 transition-all cursor-pointer shrink-0"
                          title="Tirar / Eliminar prenda del armario"
                          aria-label={`Eliminar ${item.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {/* View: AI STYLIST BY OCCASION */}
      {activeTab === 'stylist' && (
        <div className="space-y-6 animate-fade-in">
          
          {/* Hero Banner / Header */}
          <div className="bg-[#171a24] border border-[#e0a96d]/20 p-6 rounded-2xl relative overflow-hidden shadow-xl">
            <div className="absolute -top-12 -right-12 w-48 h-48 bg-[#e0a96d]/5 rounded-full blur-2xl pointer-events-none" />
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 relative z-10">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="p-1.5 rounded-lg bg-[#e0a96d]/10 border border-[#e0a96d]/25 text-[#e0a96d]">
                    <Sparkles className="w-4 h-4" />
                  </span>
                  <span className="text-xs font-bold text-[#e0a96d] uppercase tracking-wider font-mono">
                    AURA Personal Stylist AI
                  </span>
                </div>
                <h3 className="text-xl font-bold text-slate-100 font-outfit">
                  Estilista IA: Outfits por Ocasión & Reunión
                </h3>
                <p className="text-xs text-slate-400 mt-1 max-w-2xl leading-relaxed">
                  Indica qué tipo de reunión, junta o evento tienes hoy. La inteligencia artificial analizará tus <span className="text-emerald-400 font-semibold">{cleanGarments.length} prendas limpias</span> para armar una combinación óptima, cuidando etiqueta, paleta de color y estilo.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2 self-start md:self-center">
                <span className={`text-[10px] font-bold px-3 py-1 rounded-full border flex items-center gap-1.5 ${
                  geminiApiKey?.trim()
                    ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                }`}>
                  <span className={`w-2 h-2 rounded-full ${geminiApiKey?.trim() ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                  <span>{geminiApiKey?.trim() ? 'Gemini 3 Flash Conectado' : 'Modo Algorítmico Local'}</span>
                </span>
                {!geminiApiKey?.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      setTempApiKey('');
                      setShowApiKeyModal(true);
                    }}
                    className="text-[10px] text-[#e0a96d] hover:underline font-bold"
                  >
                    Activar Gemini IA &rarr;
                  </button>
                )}
              </div>
            </div>

            {/* Clean garments availability bar */}
            <div className="mt-6 pt-4 border-t border-slate-800/80 grid grid-cols-2 sm:grid-cols-5 gap-3 relative z-10">
              <div className="p-2.5 bg-[#0b0c10] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-500 block uppercase font-mono">Tops Limpios</span>
                <span className={`text-sm font-bold font-outfit ${cleanCountByCategory.tops > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {cleanCountByCategory.tops}
                </span>
              </div>
              <div className="p-2.5 bg-[#0b0c10] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-500 block uppercase font-mono">Pantalones Limpios</span>
                <span className={`text-sm font-bold font-outfit ${cleanCountByCategory.bottoms > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {cleanCountByCategory.bottoms}
                </span>
              </div>
              <div className="p-2.5 bg-[#0b0c10] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-500 block uppercase font-mono">Abrigos / Blazers</span>
                <span className={`text-sm font-bold font-outfit ${cleanCountByCategory.outerwear > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {cleanCountByCategory.outerwear}
                </span>
              </div>
              <div className="p-2.5 bg-[#0b0c10] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-500 block uppercase font-mono">Calzado Limpio</span>
                <span className={`text-sm font-bold font-outfit ${cleanCountByCategory.footwear > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {cleanCountByCategory.footwear}
                </span>
              </div>
              <div className="col-span-2 sm:col-span-1 p-2.5 bg-[#0b0c10] border border-slate-800 rounded-lg text-center">
                <span className="text-[10px] text-slate-500 block uppercase font-mono">Accesorios</span>
                <span className={`text-sm font-bold font-outfit ${cleanCountByCategory.accessories > 0 ? 'text-emerald-400' : 'text-slate-500'}`}>
                  {cleanCountByCategory.accessories}
                </span>
              </div>
            </div>

            {/* Warning if 0 bottoms or 0 tops */}
            {(cleanCountByCategory.tops === 0 || cleanCountByCategory.bottoms === 0) && (
              <div className="mt-3 p-3 bg-amber-500/10 border border-amber-500/20 rounded-lg flex items-center gap-2 text-xs text-amber-300 relative z-10">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-400" />
                <span>
                  {cleanCountByCategory.bottoms === 0 && cleanCountByCategory.tops === 0
                    ? 'No tienes tops ni pantalones marcados como limpios. Puedes cambiar su estado a "Limpia" en la pestaña Mi Armario.'
                    : cleanCountByCategory.bottoms === 0
                    ? 'Nota: No tienes pantalones limpios. La IA intentará sugerir un look o puedes marcar alguno como limpio.'
                    : 'Nota: No tienes prendas superiores (tops) limpias registradas actualmente.'}
                </span>
              </div>
            )}
          </div>

          {/* Occasion Selector & Input Form */}
          <div className="bg-[#171a24] border border-[#e0a96d]/15 p-6 rounded-2xl space-y-6 shadow-lg">
            <div>
              <label className="block text-xs font-bold text-[#e0a96d] uppercase tracking-wider mb-2 font-mono flex items-center gap-1.5">
                <Briefcase className="w-3.5 h-3.5" />
                <span>1. Elige una Ocasión o Tipo de Reunión</span>
              </label>
              
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {presetOccasions.map((occ) => {
                  const isSelected = selectedOccasionPreset === occ.label && !customOccasion.trim();
                  return (
                    <button
                      key={occ.id}
                      type="button"
                      onClick={() => {
                        setSelectedOccasionPreset(occ.label);
                        setCustomOccasion('');
                      }}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                        isSelected
                          ? 'bg-[#e0a96d]/10 border-[#e0a96d] shadow-md shadow-[#e0a96d]/5'
                          : 'bg-[#0b0c10] border-slate-800 hover:border-slate-700'
                      }`}
                    >
                      <span className="text-xl shrink-0 p-1 rounded-lg bg-slate-900 border border-slate-800">
                        {occ.icon}
                      </span>
                      <div className="flex-1 min-w-0">
                        <h5 className={`text-xs font-bold font-outfit ${isSelected ? 'text-[#e0a96d]' : 'text-slate-200'}`}>
                          {occ.label}
                        </h5>
                        <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                          {occ.desc}
                        </p>
                      </div>
                      {isSelected && (
                        <CheckCircle2 className="w-4 h-4 text-[#e0a96d] shrink-0 mt-0.5" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Custom Occasion Description Input */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[#e0a96d] uppercase tracking-wider font-mono flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5" />
                <span>2. O escribe detalles específicos de tu reunión (Opcional)</span>
              </label>
              <div className="relative">
                <input
                  type="text"
                  placeholder="Ej. Junta con inversionistas por la tarde en terraza templada, formal pero no acartonado..."
                  value={customOccasion}
                  onChange={(e) => setCustomOccasion(e.target.value)}
                  className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-xl py-3 px-4 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#e0a96d] shadow-inner"
                />
                {customOccasion && (
                  <button
                    type="button"
                    onClick={() => setCustomOccasion('')}
                    className="absolute right-3 top-3 text-slate-500 hover:text-slate-300 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-500">
                * Puedes especificar clima, lugar, nivel de jerarquía o requerimientos de confort.
              </p>
            </div>

            {/* CTA Button */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-slate-400 flex items-center gap-2">
                <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Solo se utilizarán prendas marcadas como <strong>limpias ({cleanGarments.length})</strong>.</span>
              </div>

              <button
                type="button"
                disabled={isGeneratingOutfit || cleanGarments.length === 0}
                onClick={() => handleGenerateOutfit()}
                className={`w-full sm:w-auto btn-rose-gold text-xs font-bold py-3 px-6 rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-lg ${
                  isGeneratingOutfit ? 'opacity-80 cursor-wait' : ''
                }`}
              >
                {isGeneratingOutfit ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-[#0b0c10]" />
                    <span>Diseñando Outfit con IA...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-[#0b0c10]" />
                    <span>Armar Outfit para esta Reunión</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Recommended Outfit Display */}
          {recommendedOutfit && (
            <div className="bg-[#171a24] border border-[#e0a96d]/30 rounded-2xl p-6 space-y-6 shadow-2xl animate-fade-in">
              
              {/* Header */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
                <div className="space-y-1">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-[#e0a96d] font-bold flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" /> Propuesta de tu Estilista
                  </span>
                  <h4 className="text-xl font-bold text-slate-100 font-outfit">
                    {recommendedOutfit.outfitName}
                  </h4>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  <span className="bg-[#e0a96d]/15 text-[#e0a96d] border border-[#e0a96d]/30 text-xs font-bold px-3 py-1 rounded-full">
                    {recommendedOutfit.formalityLevel || 'Smart Casual'}
                  </span>
                </div>
              </div>

              {/* Rationale & Tips Box */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-[#0b0c10] border border-[#e0a96d]/15 rounded-xl space-y-1.5">
                  <span className="text-xs font-bold text-[#e0a96d] flex items-center gap-1.5 font-outfit">
                    <Compass className="w-3.5 h-3.5" />
                    <span>Por qué funciona este look</span>
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {recommendedOutfit.styleRationale}
                  </p>
                </div>

                <div className="p-4 bg-[#0b0c10] border border-[#e0a96d]/15 rounded-xl space-y-1.5">
                  <span className="text-xs font-bold text-[#e0a96d] flex items-center gap-1.5 font-outfit">
                    <Award className="w-3.5 h-3.5" />
                    <span>Cómo mejorar el uso de estas prendas</span>
                  </span>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {recommendedOutfit.stylingTips}
                  </p>
                </div>
              </div>

              {/* Bra / Underwear Tip & What to Avoid in AI Stylist */}
              {(recommendedOutfit.underwearAndBraTip || recommendedOutfit.whatToAvoid?.length > 0 || recommendedOutfit.suggestedUpgradeToBuy) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {recommendedOutfit.underwearAndBraTip && (
                    <div className="p-4 bg-[#0b0c10] border border-pink-500/25 rounded-xl space-y-1.5">
                      <span className="text-xs font-bold text-pink-300 flex items-center gap-1.5 font-outfit">
                        <span>👙</span>
                        <span>Ropa Interior & Brasier para este Outfit</span>
                      </span>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {recommendedOutfit.underwearAndBraTip}
                      </p>
                      {recommendedOutfit.suggestedUpgradeToBuy && (
                        <p className="text-[11px] text-amber-300/90 pt-1.5 border-t border-slate-800">
                          <strong>🛒 Si compras algo para complementar:</strong> {recommendedOutfit.suggestedUpgradeToBuy}
                        </p>
                      )}
                    </div>
                  )}

                  {recommendedOutfit.hairstyleRecommendation && (
                    <div className="p-4 bg-[#0b0c10] border border-violet-500/25 rounded-xl space-y-1.5">
                      <span className="text-xs font-bold text-violet-300 flex items-center gap-1.5 font-outfit">
                        <span>💇‍♀️</span>
                        <span>Peinado Recomendado para este Look</span>
                      </span>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {recommendedOutfit.hairstyleRecommendation}
                      </p>
                    </div>
                  )}

                  {recommendedOutfit.whatToAvoid?.length > 0 && (
                    <div className="p-4 bg-[#0b0c10] border border-rose-500/25 rounded-xl space-y-1.5">
                      <span className="text-xs font-bold text-rose-300 flex items-center gap-1.5 font-outfit">
                        <span>🚫</span>
                        <span>Qué EVITAR cuando uses este conjunto</span>
                      </span>
                      <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                        {recommendedOutfit.whatToAvoid.map((avoid, idx) => (
                          <li key={idx}>{avoid.replace(/^🚫\s*/, '')}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}

              {/* Garments Visual Grid */}
              <div className="space-y-3">
                <h5 className="text-xs font-bold text-slate-400 uppercase tracking-wider font-mono flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#e0a96d]" />
                  <span>Prendas seleccionadas ({recommendedOutfit.selectedGarmentIds.length})</span>
                </h5>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  {recommendedOutfit.selectedGarmentIds.map((garmentId) => {
                    const garment = wardrobe.find(g => g.id === garmentId);
                    if (!garment) return null;

                    return (
                      <div
                        key={garment.id}
                        className="bg-[#0b0c10] border border-[#e0a96d]/20 rounded-xl overflow-hidden shadow flex flex-col justify-between hover:border-[#e0a96d]/40 transition-all"
                      >
                        {/* Photo or placeholder */}
                        <div className="relative h-36 bg-slate-900 flex items-center justify-center overflow-hidden border-b border-slate-800">
                          {garment.image ? (
                            <img
                              src={garment.image}
                              alt={garment.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Shirt className="w-12 h-12 text-slate-700" />
                          )}
                          <span className="absolute top-2 left-2 bg-[#0b0c10]/80 backdrop-blur-sm border border-slate-700 text-slate-300 text-[9px] font-bold px-2 py-0.5 rounded capitalize">
                            {categories[garment.category]?.split(' / ')[0] || garment.category}
                          </span>
                          <span className="absolute top-2 right-2 bg-emerald-500/90 text-white text-[9px] font-bold px-2 py-0.5 rounded-full flex items-center gap-0.5 shadow">
                            <Check className="w-2.5 h-2.5" />
                            <span>Limpia</span>
                          </span>
                        </div>

                        {/* Details */}
                        <div className="p-3.5 space-y-2">
                          <h6 className="text-xs font-bold text-slate-100 font-outfit line-clamp-1">
                            {garment.name}
                          </h6>
                          <div className="flex items-center justify-between text-[11px] text-slate-400">
                            <span>Color:</span>
                            <span className="font-semibold text-slate-200">{garment.color}</span>
                          </div>

                          {garment.tags?.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-1">
                              {garment.tags.slice(0, 3).map((t, idx) => (
                                <span
                                  key={idx}
                                  className="text-[9px] text-[#e0a96d] bg-[#e0a96d]/10 px-1.5 py-0.5 rounded border border-[#e0a96d]/20"
                                >
                                  #{t}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Action Buttons Bar */}
              <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => handleGenerateOutfit()}
                  className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2.5 px-4 rounded-xl flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#e0a96d]" />
                  <span>Generar otra opción</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleWearOutfit}
                    className="border border-rose-500/30 hover:bg-rose-500/10 text-rose-300 text-xs font-bold py-2.5 px-4 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all"
                    title="Marca estas prendas como usadas / en lavandería"
                  >
                    <Shirt className="w-3.5 h-3.5 text-rose-400" />
                    <span>Vestir Outfit Hoy (Mover a Lavandería)</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleSaveRecommendedOutfit}
                    className="btn-rose-gold text-xs font-bold py-2.5 px-5 rounded-xl flex items-center gap-1.5 cursor-pointer shadow-lg transition-all"
                  >
                    <BookmarkPlus className="w-4 h-4 text-[#0b0c10]" />
                    <span>Guardar en Mis Outfits</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* View: OUTFIT SUGGESTER / CREATOR / PHOTO EVALUATOR */}
      {activeTab === 'outfits' && (
        <div className="space-y-8">

          {/* ========================================================== */}
          {/* AI OUTFIT PHOTO EVALUATOR & ELEMENT SEPARATOR STUDIO */}
          {/* ========================================================== */}
          <div className="bg-[#171a24] border border-[#e0a96d]/25 p-5 sm:p-6 rounded-2xl shadow-xl space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#e0a96d]/15 border border-[#e0a96d]/30 flex items-center justify-center shrink-0">
                  <Camera className="w-5 h-5 text-[#e0a96d]" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-base sm:text-lg font-extrabold text-slate-100 font-outfit">
                      Evaluar Foto de un Outfit & Separar cada Prenda
                    </h3>
                    <span className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/30 flex items-center gap-1">
                      <Heart className="w-3 h-3 fill-rose-400 text-rose-400" />
                      <span>Favoritos + Desglose IA</span>
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Sube una foto de un outfit que te gustó para recibir retroalimentación de imagen. Si nos gusta cómo se te ve, guárdalo en tus <strong>Outfits Favoritos</strong> y separaremos cada elemento automáticamente en tu armario.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsEvaluatingOutfitPhoto(!isEvaluatingOutfitPhoto)}
                className="text-xs font-bold text-[#e0a96d] hover:underline self-start sm:self-center shrink-0 cursor-pointer"
              >
                {isEvaluatingOutfitPhoto ? 'Ocultar panel' : 'Abrir evaluador'}
              </button>
            </div>

            {isEvaluatingOutfitPhoto && (
              <div className="space-y-5 animate-fade-in">
                {/* Upload + Optional Notes Row */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <div className="lg:col-span-6 bg-[#0b0c10] border border-[#e0a96d]/20 rounded-xl p-4 flex flex-col justify-center">
                    {outfitPhotoImage ? (
                      <div className="flex flex-col sm:flex-row items-center gap-4">
                        <div className="relative w-32 h-36 rounded-xl overflow-hidden border border-[#e0a96d]/35 bg-slate-900 shrink-0 shadow-md">
                          <img src={outfitPhotoImage} alt="Outfit subido" className="w-full h-full object-cover" />
                          <button
                            type="button"
                            onClick={() => {
                              setOutfitPhotoImage('');
                              setOutfitPhotoAnalysis(null);
                            }}
                            className="absolute top-1.5 right-1.5 bg-rose-500/85 hover:bg-rose-600 text-white p-1 rounded-full cursor-pointer"
                            title="Quitar foto"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex-1 space-y-2 text-center sm:text-left">
                          {isAnalyzingOutfitPhoto ? (
                            <div className="space-y-1">
                              <span className="flex items-center justify-center sm:justify-start gap-2 text-xs font-bold text-[#e0a96d] animate-pulse">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Analizando tu outfit y separando cada elemento...</span>
                              </span>
                              <p className="text-[11px] text-slate-400">
                                Evaluando proporción, armonía de color, silueta y detectando cada prenda.
                              </p>
                            </div>
                          ) : (
                            <>
                              <span className="text-xs font-bold text-emerald-400 flex items-center justify-center sm:justify-start gap-1.5">
                                <Sparkles className="w-3.5 h-3.5" />
                                <span>Foto de outfit lista</span>
                              </span>
                              <p className="text-[11px] text-slate-400">
                                Puedes re-analizar si agregaste notas o cambiar la fotografía.
                              </p>
                              <div className="flex flex-wrap gap-2 justify-center sm:justify-start pt-1">
                                <button
                                  type="button"
                                  onClick={handleReanalyzeOutfitPhoto}
                                  disabled={isAnalyzingOutfitPhoto}
                                  className="bg-[#e0a96d]/15 hover:bg-[#e0a96d]/25 border border-[#e0a96d]/35 text-[#e0a96d] text-xs font-bold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer"
                                >
                                  <Sparkles className="w-3.5 h-3.5" />
                                  <span>Re-evaluar Outfit</span>
                                </button>
                                <label className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-semibold py-1.5 px-3 rounded-lg flex items-center gap-1.5 cursor-pointer">
                                  <Camera className="w-3.5 h-3.5" />
                                  <span>Cambiar foto</span>
                                  <input
                                    type="file"
                                    accept="image/*"
                                    capture="environment"
                                    onChange={handleOutfitPhotoUpload}
                                    className="hidden"
                                  />
                                </label>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    ) : (
                      <label className="flex flex-col sm:flex-row items-center justify-center gap-4 p-5 border-2 border-dashed border-[#e0a96d]/30 hover:border-[#e0a96d] hover:bg-[#e0a96d]/5 rounded-xl cursor-pointer transition-all group">
                        <div className="p-3.5 bg-[#e0a96d]/10 text-[#e0a96d] rounded-full group-hover:scale-110 transition-transform">
                          <Camera className="w-6 h-6" />
                        </div>
                        <div className="text-center sm:text-left">
                          <span className="text-xs font-bold text-slate-100 block">
                            Subir foto con el outfit que te gustó
                          </span>
                          <span className="text-[11px] text-slate-400 block mt-0.5">
                            La IA te dará retroalimentación de cómo se te ve y separará cada prenda (top, pantalón, tercera pieza, calzado y accesorios).
                          </span>
                        </div>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          onChange={handleOutfitPhotoUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>

                  <div className="lg:col-span-6 bg-[#0b0c10] border border-slate-800 rounded-xl p-4 flex flex-col justify-between space-y-3">
                    <div>
                      <label className="block text-xs font-bold text-slate-300 mb-1">
                        Notas o prendas del outfit (Opcional — ayuda a precisar o evaluar sin foto)
                      </label>
                      <textarea
                        value={outfitPhotoNotes}
                        onChange={(e) => setOutfitPhotoNotes(e.target.value)}
                        placeholder="Ej. Blazer negro estructurado + blusa blanca en V + pantalón cargo tiro alto + botines negros para salida de viernes..."
                        className="w-full bg-[#171a24] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] h-20 resize-none"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] text-slate-400">
                        Perfil activo: <strong className="text-[#e0a96d]">{bodyTypeProfile.split('(')[0]}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={handleReanalyzeOutfitPhoto}
                        disabled={isAnalyzingOutfitPhoto}
                        className="btn-rose-gold text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 cursor-pointer shadow"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{outfitPhotoAnalysis ? 'Actualizar Evaluación' : 'Evaluar y Separar Elementos'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ANALYSIS RESULT: 1) STYLIST FEEDBACK & 2) SEPARATED ELEMENTS */}
                {outfitPhotoAnalysis && (
                  <div className="bg-[#0b0c10] border border-[#e0a96d]/35 rounded-2xl p-5 space-y-6 animate-fade-in">
                    {/* Outfit Name, Occasion & Overall Verdict Header */}
                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-800 pb-4">
                      <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-[10px] uppercase font-bold text-[#e0a96d] mb-1">
                            Nombre del Outfit
                          </label>
                          <input
                            type="text"
                            value={outfitPhotoAnalysis.outfitName || ''}
                            onChange={(e) =>
                              setOutfitPhotoAnalysis(prev => ({ ...prev, outfitName: e.target.value }))
                            }
                            className="w-full bg-[#171a24] border border-[#e0a96d]/30 rounded-lg py-1.5 px-3 text-xs font-bold text-slate-100 focus:outline-none focus:border-[#e0a96d]"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] uppercase font-bold text-slate-400 mb-1">
                            Ocasión / Estilo Ideal
                          </label>
                          <input
                            type="text"
                            value={outfitPhotoAnalysis.occasion || ''}
                            onChange={(e) =>
                              setOutfitPhotoAnalysis(prev => ({ ...prev, occasion: e.target.value }))
                            }
                            className="w-full bg-[#171a24] border border-slate-700 rounded-lg py-1.5 px-3 text-xs text-slate-200 focus:outline-none focus:border-[#e0a96d]"
                          />
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-start md:self-end shrink-0">
                        <span className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-200 text-xs font-extrabold flex items-center gap-1.5">
                          <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                          <span>Score: {outfitPhotoAnalysis.feedback?.overallScore || 9.0}/10</span>
                        </span>
                      </div>
                    </div>

                    {/* 1. Retroalimentación del Outfit Completo */}
                    {outfitPhotoAnalysis.feedback && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <span className="text-sm">🪞</span>
                          <h4 className="text-xs sm:text-sm font-extrabold text-[#e0a96d] font-outfit">
                            {outfitPhotoAnalysis.feedback.verdictTitle}
                          </h4>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                          <div className="bg-[#171a24] p-3.5 rounded-xl border border-slate-800 space-y-1">
                            <span className="text-[10px] font-bold text-[#e0a96d] uppercase tracking-wider block">
                              ✨ ¿Cómo se te ve el outfit en conjunto?
                            </span>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {outfitPhotoAnalysis.feedback.overallFeedback}
                            </p>
                          </div>

                          <div className="bg-[#171a24] p-3.5 rounded-xl border border-slate-800 space-y-1">
                            <span className="text-[10px] font-bold text-sky-300 uppercase tracking-wider block">
                              ⏳ Armonía con tu Tipo de Cuerpo
                            </span>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {outfitPhotoAnalysis.feedback.bodyTypeFeedback}
                            </p>
                          </div>

                          <div className="bg-[#171a24] p-3.5 rounded-xl border border-slate-800 space-y-1">
                            <span className="text-[10px] font-bold text-emerald-300 uppercase tracking-wider block">
                              🎨 Color y Proporción Visual
                            </span>
                            <p className="text-[11px] text-slate-300 leading-relaxed">
                              {outfitPhotoAnalysis.feedback.colorAndProportionAnalysis}
                            </p>
                          </div>
                        </div>

                        {(outfitPhotoAnalysis.feedback.underwearAndBraTip || outfitPhotoAnalysis.feedback.hairstyleRecommendation) && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            {outfitPhotoAnalysis.feedback.underwearAndBraTip && (
                              <div className="bg-[#171a24] p-3.5 rounded-xl border border-pink-500/25 space-y-1">
                                <span className="text-[10px] font-bold text-pink-300 uppercase tracking-wider block">
                                  👙 Brasier & Ropa Interior Recomendada (y qué evitar)
                                </span>
                                <p className="text-[11px] text-slate-300 leading-relaxed">
                                  {outfitPhotoAnalysis.feedback.underwearAndBraTip}
                                </p>
                              </div>
                            )}

                            {outfitPhotoAnalysis.feedback.hairstyleRecommendation && (
                              <div className="bg-[#171a24] p-3.5 rounded-xl border border-violet-500/25 space-y-1">
                                <span className="text-[10px] font-bold text-violet-300 uppercase tracking-wider block">
                                  💇‍♀️ Peinado Recomendado para este Outfit
                                </span>
                                <p className="text-[11px] text-slate-300 leading-relaxed">
                                  {outfitPhotoAnalysis.feedback.hairstyleRecommendation}
                                </p>
                              </div>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {outfitPhotoAnalysis.feedback.stylingTips?.length > 0 && (
                            <div className="bg-[#171a24]/90 px-3.5 py-2.5 rounded-xl border border-[#e0a96d]/20 text-[11px] text-slate-300 space-y-1">
                              <strong className="text-[#e0a96d] block">💡 Cómo mejorar aún más este look:</strong>
                              <ul className="list-disc list-inside space-y-0.5">
                                {outfitPhotoAnalysis.feedback.stylingTips.map((t, i) => (
                                  <li key={i}>{t}</li>
                                ))}
                              </ul>
                            </div>
                          )}

                          {outfitPhotoAnalysis.feedback.whatToAvoid?.length > 0 && (
                            <div className="bg-[#171a24]/90 px-3.5 py-2.5 rounded-xl border border-rose-500/25 text-[11px] text-slate-300 space-y-1">
                              <strong className="text-rose-300 block">🚫 Qué EVITAR cuando uses este outfit:</strong>
                              <ul className="list-disc list-inside space-y-0.5">
                                {outfitPhotoAnalysis.feedback.whatToAvoid.map((av, i) => (
                                  <li key={i}>{av.replace(/^🚫\s*/, '')}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      </div>
                    )}

                    {/* 2. Elementos Separados del Outfit */}
                    <div className="space-y-3 pt-2 border-t border-slate-800">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h5 className="text-xs sm:text-sm font-bold text-slate-100 font-outfit flex items-center gap-1.5">
                            <Layers className="w-4 h-4 text-[#e0a96d]" />
                            <span>
                              Elementos Separados del Outfit ({(outfitPhotoAnalysis.detectedElements || []).filter(e => e.includeInSave).length})
                            </span>
                          </h5>
                          <p className="text-[11px] text-slate-400">
                            Cada prenda se separa individualmente: si ya existe en tu armario se vincula, y si es nueva se agrega a <strong>Mi Armario</strong> al guardar en Favoritos.
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(outfitPhotoAnalysis.detectedElements || []).map((el) => {
                          const existingGarment = el.matchedGarmentId
                            ? safeWardrobe.find(g => g && String(g.id) === String(el.matchedGarmentId))
                            : null;

                          return (
                            <div
                              key={el.id}
                              className={`p-3.5 rounded-xl border transition-all space-y-2.5 ${
                                el.includeInSave
                                  ? 'bg-[#171a24] border-[#e0a96d]/30'
                                  : 'bg-[#171a24]/40 border-slate-800 opacity-55'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(el.includeInSave)}
                                    onChange={(e) =>
                                      handleUpdateDetectedElement(el.id, { includeInSave: e.target.checked })
                                    }
                                    className="accent-[#e0a96d] w-4 h-4 rounded cursor-pointer shrink-0"
                                  />
                                  <input
                                    type="text"
                                    value={el.name}
                                    onChange={(e) => handleUpdateDetectedElement(el.id, { name: e.target.value })}
                                    className="bg-[#0b0c10] border border-slate-700 focus:border-[#e0a96d] rounded-lg px-2.5 py-1 text-xs font-bold text-slate-100 w-full focus:outline-none"
                                  />
                                </label>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setOutfitPhotoAnalysis(prev => ({
                                      ...prev,
                                      detectedElements: (prev?.detectedElements || []).filter(x => x.id !== el.id)
                                    }))
                                  }
                                  className="text-slate-500 hover:text-rose-400 p-1 cursor-pointer"
                                  title="Quitar este elemento"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>

                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <span className="text-[10px] text-slate-400 block mb-0.5">Categoría</span>
                                  <select
                                    value={el.category || 'tops'}
                                    onChange={(e) =>
                                      handleUpdateDetectedElement(el.id, { category: e.target.value })
                                    }
                                    className="w-full bg-[#0b0c10] border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none"
                                  >
                                    {Object.entries(categories).map(([catKey, catLabel]) => (
                                      <option key={catKey} value={catKey}>
                                        {catLabel.split(' / ')[0]}
                                      </option>
                                    ))}
                                  </select>
                                </div>

                                <div>
                                  <span className="text-[10px] text-slate-400 block mb-0.5">Color</span>
                                  <input
                                    type="text"
                                    value={el.color || ''}
                                    onChange={(e) => handleUpdateDetectedElement(el.id, { color: e.target.value })}
                                    className="w-full bg-[#0b0c10] border border-slate-700 rounded-lg px-2 py-1 text-[11px] text-slate-200 focus:outline-none"
                                  />
                                </div>
                              </div>

                              {el.roleInOutfit && (
                                <p className="text-[10px] text-slate-400 italic">
                                  ✨ {el.roleInOutfit}
                                </p>
                              )}

                              {/* Link to existing garment vs create new garment */}
                              <div className="pt-1 flex items-center justify-between gap-2 border-t border-slate-800/80">
                                {existingGarment ? (
                                  <div className="flex flex-wrap items-center justify-between gap-1.5 w-full">
                                    <span className="text-[10px] text-emerald-400 font-semibold truncate">
                                      🔗 Coincide en tu armario: "{existingGarment.name}"
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleUpdateDetectedElement(el.id, {
                                          linkMode: el.linkMode === 'existing' ? 'create_new' : 'existing'
                                        })
                                      }
                                      className="text-[10px] px-2 py-0.5 rounded bg-[#0b0c10] border border-slate-700 text-slate-300 hover:border-[#e0a96d] cursor-pointer shrink-0"
                                    >
                                      {el.linkMode === 'existing' ? 'Usando existente (Cambiar a nueva)' : 'Crear como nueva (Cambiar a existente)'}
                                    </button>
                                  </div>
                                ) : (
                                  <span className="text-[10px] text-[#e0a96d] font-semibold">
                                    ✨ Se guardará como prenda separada en Mi Armario
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Quick manual element adder */}
                      <div className="flex flex-wrap items-center gap-2 pt-2">
                        <input
                          type="text"
                          value={newElementDraftName}
                          onChange={(e) => setNewElementDraftName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && newElementDraftName.trim()) {
                              e.preventDefault();
                              handleAddManualDetectedElement();
                            }
                          }}
                          placeholder="¿Faltó separar alguna pieza o accesorio? Escríbela aquí..."
                          className="flex-1 min-w-[200px] bg-[#171a24] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-[#e0a96d]"
                        />
                        <select
                          value={newElementDraftCategory}
                          onChange={(e) => setNewElementDraftCategory(e.target.value)}
                          className="bg-[#171a24] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200"
                        >
                          {Object.entries(categories).map(([k, v]) => (
                            <option key={k} value={k}>{v.split(' / ')[0]}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          value={newElementDraftColor}
                          onChange={(e) => setNewElementDraftColor(e.target.value)}
                          placeholder="Color"
                          className="w-28 bg-[#171a24] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddManualDetectedElement}
                          className="bg-[#171a24] hover:bg-slate-800 border border-[#e0a96d]/35 text-[#e0a96d] text-xs font-bold px-3 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Añadir pieza</span>
                        </button>
                      </div>
                    </div>

                    {/* Save as Favorite Outfit + Separate Elements CTA */}
                    <div className="pt-4 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setOutfitPhotoAnalysis(null);
                          setOutfitPhotoImage('');
                        }}
                        className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2.5 px-4 rounded-xl cursor-pointer"
                      >
                        Descartar evaluación
                      </button>

                      <button
                        type="button"
                        onClick={handleSaveAnalyzedOutfitAsFavorite}
                        className="btn-rose-gold text-xs sm:text-sm font-extrabold py-3 px-6 rounded-xl flex items-center gap-2 cursor-pointer shadow-lg transition-all"
                      >
                        <Heart className="w-4 h-4 fill-[#0b0c10] text-[#0b0c10]" />
                        <span>¡Nos gusta! Guardar en Favoritos y Separar Prendas en Mi Armario</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
          
          {/* Predefined Looks Section */}
          <div className="bg-[#171a24] border border-[#e0a96d]/15 p-6 rounded-xl shadow-lg">
            <h3 className="text-lg font-bold text-slate-100 font-outfit mb-2 flex items-center gap-1.5">
              <Sparkles className="w-5 h-5 text-[#e0a96d]" /> Combinaciones Estilísticas Sugeridas
            </h3>
            <p className="text-xs text-slate-400 mb-6">Reglas de estilo que revisan automáticamente la disponibilidad limpia de tus prendas.</p>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {predefinedLooks.map(look => {
                const statusInfo = resolveLookStatus(look.items);
                
                return (
                  <div key={look.id} className="bg-[#0b0c10] border border-[#e0a96d]/10 p-5 rounded-xl flex flex-col justify-between space-y-4">
                    <div>
                      <div className="flex justify-between items-start gap-4">
                        <h4 className="font-bold text-sm text-[#e0a96d] font-outfit">{look.name}</h4>
                        {statusInfo.anyDirty ? (
                          <span className="bg-rose-500/10 text-rose-400 border border-rose-500/25 text-[9px] font-bold px-2 py-0.5 rounded flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                            <span>Piezas Sucias</span>
                          </span>
                        ) : statusInfo.allAvailable ? (
                          <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 text-[9px] font-bold px-2 py-0.5 rounded">
                            ✓ Listo para Usar
                          </span>
                        ) : (
                          <span className="bg-slate-800 text-slate-400 text-[9px] font-bold px-2 py-0.5 rounded">
                            Incompleto
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">{look.description}</p>
                      
                      <div className="mt-4 space-y-1.5">
                        {statusInfo.items.map((it, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs p-1 px-2 rounded hover:bg-slate-800/40">
                            <span className="text-slate-400 truncate max-w-[60%]">{it.required}</span>
                            {it.available ? (
                              <span className={`text-[10px] font-semibold ${it.isClean ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {it.isClean ? 'Limpia' : '⚠️ Tintor/Sucia'}
                              </span>
                            ) : (
                              <span className="text-[10px] text-slate-600 italic">No registrada</span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="text-[10px] text-slate-500 italic pt-2 border-t border-slate-900">
                      Ideal para: {look.id === 'look-geek-chic' ? 'Reuniones de trabajo o salidas de fin de semana' : 'Días de home office confortables.'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Custom Outfits & Favorites Section */}
          <div className="bg-[#171a24] border border-[#e0a96d]/15 p-6 rounded-xl shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 className="text-lg font-bold text-slate-100 font-outfit flex items-center gap-2">
                  <span>Mis Outfits Guardados & Favoritos</span>
                </h3>
                <p className="text-xs text-slate-400 mt-1">
                  Consulta tus outfits favoritos con sus prendas separadas y dale seguimiento a qué piezas están limpias.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOutfitFilter('all')}
                  className={`text-xs font-bold py-1.5 px-3.5 rounded-lg border cursor-pointer transition-all ${
                    outfitFilter === 'all'
                      ? 'bg-[#e0a96d]/20 text-[#e0a96d] border-[#e0a96d]/40'
                      : 'bg-[#0b0c10] text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  Todos ({safeCustomOutfits.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOutfitFilter('favorites')}
                  className={`text-xs font-bold py-1.5 px-3.5 rounded-lg border cursor-pointer transition-all flex items-center gap-1.5 ${
                    outfitFilter === 'favorites'
                      ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                      : 'bg-[#0b0c10] text-slate-400 border-slate-800 hover:text-rose-300'
                  }`}
                >
                  <Heart className="w-3.5 h-3.5 fill-rose-400 text-rose-400" />
                  <span>Favoritos ({safeCustomOutfits.filter(o => o.isFavorite).length})</span>
                </button>
                <button
                  onClick={() => setIsAddingOutfit(!isAddingOutfit)}
                  className="btn-rose-gold text-xs font-bold py-2 px-4 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all"
                >
                  <Plus className="w-4 h-4" />
                  <span>Diseñar Manualmente</span>
                </button>
              </div>
            </div>

            {/* Custom Outfit Builder Form */}
            {isAddingOutfit && (
              <form onSubmit={handleAddOutfit} className="mb-6 p-5 bg-[#0b0c10] border border-[#e0a96d]/20 rounded-xl space-y-4 animate-fade-in">
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="flex-1">
                    <label className="block text-xs font-semibold text-slate-400 mb-1">Nombre del Outfit</label>
                    <input
                      type="text"
                      placeholder="Ej. Look de Café de Especialidad"
                      value={outfitName}
                      onChange={(e) => setOutfitName(e.target.value)}
                      className="w-full bg-[#171a24] border border-[#e0a96d]/20 rounded-lg py-2 px-3 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d]"
                      required
                    />
                    {(() => {
                      const sim = findSimilarity(outfitName, customOutfits, 'name');
                      if (!sim) return null;
                      return (
                        <div className="mt-1.5 p-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300 flex items-center gap-1.5 animate-fade-in">
                          <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0 text-amber-400" />
                          <span>
                            Probablemente ya existe: <strong>"{sim.name}"</strong>.
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                  <div className="flex gap-2 items-end justify-end">
                    <button
                      type="button"
                      onClick={() => setIsAddingOutfit(false)}
                      className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-all"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      className="btn-rose-gold text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-all"
                    >
                      Guardar Outfit
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-400">Selecciona prendas de tu armario:</label>
                  <div className="max-h-60 overflow-y-auto bg-[#171a24] p-3 rounded-lg border border-slate-800 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {safeWardrobe.map(item => {
                      if (!item) return null;
                      const isSelected = selectedGarments.includes(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectGarmentForOutfit(item.id)}
                          className={`text-left p-2.5 rounded border text-xs flex justify-between items-center transition-all cursor-pointer ${
                            isSelected 
                              ? 'bg-[#e0a96d]/10 border-[#e0a96d] text-slate-100' 
                              : 'bg-[#0b0c10] border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          <span className="truncate pr-2">{item.name || 'Prenda'}</span>
                          <span className={`text-[9px] shrink-0 font-semibold px-1.5 py-0.5 rounded ${
                            item.isClean ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                          }`}>
                            {item.isClean ? 'L' : 'S'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </form>
            )}

            {/* Custom Outfits Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
              {(() => {
                const visibleOutfits = safeCustomOutfits.filter(o =>
                  outfitFilter === 'favorites' ? Boolean(o?.isFavorite) : true
                );

                if (visibleOutfits.length === 0) {
                  return (
                    <div className="col-span-full bg-[#0b0c10]/40 p-8 text-center rounded-xl border border-slate-800/80">
                      <p className="text-slate-500 text-xs italic">
                        {outfitFilter === 'favorites'
                          ? 'Aún no tienes outfits marcados con ❤️ Favorito. Sube una foto arriba o marca el corazón en cualquiera de tus outfits.'
                          : 'Aún no has diseñado combinaciones personalizadas.'}
                      </p>
                    </div>
                  );
                }

                return visibleOutfits.map(outfit => {
                  if (!outfit) return null;
                  const gList = (Array.isArray(outfit.garmentIds) ? outfit.garmentIds : [])
                    .map(id => safeWardrobe.find(w => w && w.id === id))
                    .filter(Boolean);
                  const anyDirty = gList.some(g => !g.isClean);

                  return (
                    <div
                      key={outfit.id}
                      className={`bg-[#0b0c10] border p-5 rounded-xl flex flex-col justify-between space-y-4 transition-all ${
                        outfit.isFavorite ? 'border-rose-500/35 shadow-lg shadow-rose-950/10' : 'border-[#e0a96d]/10'
                      }`}
                    >
                      <div>
                        {outfit.image && (
                          <div className="w-full h-44 rounded-xl overflow-hidden mb-3 bg-slate-900 border border-[#e0a96d]/20 relative">
                            <img src={outfit.image} alt={outfit.name} className="w-full h-full object-cover" />
                            {outfit.feedback?.overallScore && (
                              <span className="absolute bottom-2 left-2 bg-black/80 backdrop-blur-sm text-[#e0a96d] border border-[#e0a96d]/35 text-[10px] font-bold px-2.5 py-0.5 rounded-full">
                                ✨ Score IA: {outfit.feedback.overallScore}/10
                              </span>
                            )}
                          </div>
                        )}

                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <h4 className="font-bold text-sm text-[#e0a96d] font-outfit">{outfit.name}</h4>
                            {outfit.occasion && (
                              <span className="text-[10px] text-slate-400 block mt-0.5">{outfit.occasion}</span>
                            )}
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleToggleFavoriteOutfit(outfit.id)}
                              title={outfit.isFavorite ? 'Quitar de Favoritos' : 'Guardar en Favoritos'}
                              className={`p-1.5 rounded-lg border transition-all cursor-pointer ${
                                outfit.isFavorite
                                  ? 'bg-rose-500/15 border-rose-500/35 text-rose-400'
                                  : 'bg-[#171a24] border-slate-800 text-slate-500 hover:text-rose-400'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${outfit.isFavorite ? 'fill-rose-400 text-rose-400' : ''}`} />
                            </button>
                            <button
                              onClick={() => handleDeleteOutfit(outfit.id, outfit.name)}
                              className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-all cursor-pointer"
                              aria-label={`Eliminar outfit ${outfit.name}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {outfit.feedback?.overallFeedback && (
                          <p className="text-[11px] text-slate-300 bg-[#171a24]/80 border border-slate-800 rounded-lg p-2.5 mt-2.5 leading-relaxed line-clamp-3">
                            🪞 {outfit.feedback.overallFeedback}
                          </p>
                        )}

                        <div className="mt-3 space-y-1.5">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                            Elementos separados ({gList.length}):
                          </span>
                          {gList.map(g => (
                            <div key={g.id} className="flex items-center justify-between text-xs p-1.5 px-2.5 rounded-lg bg-[#171a24]/60 border border-slate-800/70">
                              <div className="min-w-0 pr-2">
                                <span className="text-slate-200 font-medium truncate block">{g.name}</span>
                                <span className="text-[9px] text-slate-400">
                                  {categories[g.category]?.split(' / ')[0] || g.category} • {g.color}
                                </span>
                              </div>
                              <span className={`text-[9px] font-bold shrink-0 ${g.isClean ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {g.isClean ? '✓ Limpia' : '🧼 Sucia'}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-900 flex items-center justify-between">
                        {anyDirty ? (
                          <span className="text-[10px] font-bold text-rose-400 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5" /> Piezas en lavandería
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-400 flex items-center gap-1">
                            <Check className="w-3.5 h-3.5" /> Todo Limpio para Usar
                          </span>
                        )}
                        <span className="text-[9px] text-slate-500">{gList.length} Prendas</span>
                      </div>
                    </div>
                  );
                });
              })()}
            </div>
          </div>

        </div>
      )}

      {/* Gemini API Key Configuration Modal */}
      {showApiKeyModal && createPortal(
        <div className="fixed inset-0 bg-[#0b0c10]/85 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
          <div className="bg-[#171a24] border border-[#e0a96d]/30 rounded-2xl max-w-md w-full p-6 space-y-4 shadow-2xl animate-modal-pop my-auto max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3 shrink-0">
              <h3 className="text-base font-bold text-slate-100 font-outfit flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#e0a96d]" />
                <span>Configurar Google Gemini AI</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="text-slate-400 hover:text-slate-200 cursor-pointer p-1 rounded-lg hover:bg-slate-800 transition-colors"
                aria-label="Cerrar modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto pr-1 flex-1 py-1">
              <p className="text-xs text-slate-300 leading-relaxed">
                La clave de API permite que Google Gemini reconozca la foto de tu ropa y autollene su categoría, corte, colores y etiquetas de estilo automáticamente.
              </p>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-400">Gemini API Key</label>
                  <button
                    type="button"
                    onClick={() => setShowTempKey(!showTempKey)}
                    className="text-[10px] text-slate-500 hover:text-slate-300 flex items-center gap-1 cursor-pointer"
                  >
                    {showTempKey ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                    <span>{showTempKey ? 'Ocultar' : 'Ver'}</span>
                  </button>
                </div>
                <input
                  type={showTempKey ? 'text' : 'password'}
                  placeholder="AIzaSy... o AQ.Ab..."
                  value={tempApiKey}
                  onChange={(e) => setTempApiKey(e.target.value)}
                  className="w-full bg-[#0b0c10] border border-[#e0a96d]/20 rounded-lg py-2.5 px-3 text-slate-100 text-xs font-mono focus:outline-none focus:border-[#e0a96d]"
                />
              </div>

              <div className="p-3 bg-[#0b0c10] rounded-lg border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-300">¿Cómo obtener tu clave?</span>
                  <span className="text-[10px] text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
                    Formatos AIzaSy... o AQ.Ab...
                  </span>
                </div>
                <p>
                  Entra a{' '}
                  <a
                    href="https://aistudio.google.com/app/apikey"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#e0a96d] hover:underline font-bold"
                  >
                    Google AI Studio
                  </a>{' '}
                  y genera tu clave gratuita. Al guardarla, se sincronizará automáticamente con todos tus dispositivos mediante tu nube de Firestore.
                </p>
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-4 border-t border-slate-800/80 shrink-0">
              <button
                type="button"
                onClick={() => setShowApiKeyModal(false)}
                className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  setGeminiApiKey(tempApiKey.trim());
                  setShowApiKeyModal(false);
                  showToast('success', 'Clave Guardada', 'Gemini AI está listo para analizar prendas.');
                  if (gImage && tempApiKey.trim()) {
                    handleReanalyze();
                  }
                }}
                className="btn-rose-gold text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-colors shadow-md"
              >
                Guardar Clave
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Garment Fit & Body-Type Critique Modal */}
      {activeFitModalGarmentId && (() => {
        const garment = safeWardrobe.find(g => g && g.id === activeFitModalGarmentId);
        if (!garment) return null;
        const fit = getCompleteGarmentFit(garment);

        return createPortal(
          <div className="fixed inset-0 bg-[#0b0c10]/85 backdrop-blur-md z-[9999] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
            <div className="bg-[#171a24] border border-[#e0a96d]/35 rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl animate-modal-pop my-auto max-h-[90vh] flex flex-col">
              <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3 shrink-0">
                <div className="flex items-center gap-2.5">
                  <span className="text-xl">🪞</span>
                  <div>
                    <h4 className="text-base font-extrabold text-slate-100 font-outfit">
                      Diagnóstico de Prenda: {garment.name}
                    </h4>
                    <span className="text-xs text-slate-400">
                      {fit.isWornOnBody ? 'Evaluación con prenda puesta' : 'Evaluación de silueta y corte'} • Calificación: <strong className="text-[#e0a96d]">{fit.overallFitScore}/10</strong>
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveFitModalGarmentId(null)}
                  className="text-slate-400 hover:text-slate-200 p-1 rounded-lg hover:bg-slate-800 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-4 overflow-y-auto pr-1 flex-1 py-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center bg-[#0b0c10] p-3.5 rounded-xl border border-slate-800">
                  <div className="sm:col-span-4">
                    {garment.image ? (
                      <div className="w-full h-40 rounded-xl overflow-hidden border border-[#e0a96d]/30 bg-slate-900">
                        <img src={garment.image} alt={garment.name} className="w-full h-full object-cover" />
                      </div>
                    ) : (
                      <div className="w-full h-36 rounded-xl border border-dashed border-[#e0a96d]/30 bg-[#171a24] flex flex-col items-center justify-center p-3 text-center">
                        <Shirt className="w-8 h-8 text-slate-500 mb-1" />
                        <span className="text-[10px] text-slate-400">Sin foto puesta aún</span>
                      </div>
                    )}
                  </div>

                  <div className="sm:col-span-8 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {[
                        { id: 'keep', label: '✅ Conservar', style: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30' },
                        { id: 'tailor_or_style', label: '✂️ Ajustar / Estilizar', style: 'bg-amber-500/15 text-amber-300 border-amber-500/30' },
                        { id: 'donate_or_discard', label: '🗑️ Tirar / Donar', style: 'bg-rose-500/15 text-rose-300 border-rose-500/30' }
                      ].map(v => (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => handleUpdateExistingGarmentVerdict(garment.id, v.id)}
                          className={`px-3 py-1 rounded-full text-xs font-bold border cursor-pointer transition-all ${
                            fit.keepVerdict === v.id
                              ? `${v.style} ring-1 ring-[#e0a96d]`
                              : 'bg-[#171a24] text-slate-400 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {v.label}
                        </button>
                      ))}
                    </div>

                    <p className="text-xs text-slate-300 leading-relaxed">
                      Sube una foto con esta prenda puesta frente al espejo para que Gemini analice la caída real sobre tus hombros, cintura y cadera.
                    </p>

                    <label className="inline-flex items-center gap-2 btn-rose-gold text-xs font-bold py-2 px-4 rounded-xl cursor-pointer shadow">
                      {isAnalyzingExistingFit ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0b0c10]" />
                          <span>Analizando cómo se te ve...</span>
                        </>
                      ) : (
                        <>
                          <Camera className="w-3.5 h-3.5 text-[#0b0c10]" />
                          <span>{garment.image ? 'Subir nueva foto puesta y re-evaluar' : 'Subir foto con la prenda puesta'}</span>
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        disabled={isAnalyzingExistingFit}
                        onChange={(e) => handleUploadWornPhotoForExistingGarment(garment, e)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>

                {/* Detailed Stylist Sections */}
                <div className="space-y-3">
                  <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-slate-800 space-y-1">
                    <span className="text-xs font-bold text-[#e0a96d] flex items-center gap-1.5">
                      <span>👗</span>
                      <span>¿Cómo se te ve? (Caída, ajuste y proporción)</span>
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">{fit.howItLooks}</p>
                  </div>

                  <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-slate-800 space-y-1">
                    <span className="text-xs font-bold text-sky-300 flex items-center gap-1.5">
                      <span>⏳</span>
                      <span>¿Queda con tu tipo de cuerpo?</span>
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">{fit.bodyTypeMatch}</p>
                  </div>

                  <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-slate-800 space-y-1">
                    <span className={`text-xs font-bold flex items-center gap-1.5 ${
                      fit.keepVerdict === 'donate_or_discard' ? 'text-rose-400' :
                      fit.keepVerdict === 'tailor_or_style' ? 'text-amber-400' : 'text-emerald-400'
                    }`}>
                      <span>⚖️</span>
                      <span>Veredicto: ¿Deberías conservarla o tirarla?</span>
                    </span>
                    <p className="text-xs text-slate-300 leading-relaxed">{fit.keepOrDiscardReason}</p>
                  </div>

                  {/* Bra & Underwear Guide */}
                  {fit.underwearAndBraGuide?.recommendedBra && (
                    <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-pink-500/30 space-y-2">
                      <span className="text-xs font-extrabold text-pink-300 flex items-center gap-1.5">
                        <span>👙</span>
                        <span>Guía de Brasier & Ropa Interior (Qué usar vs. Qué evitar)</span>
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="bg-[#171a24] p-2.5 rounded-lg border border-emerald-500/25 space-y-1">
                          <strong className="text-emerald-300 block text-[11px]">✅ Brasier / Interior ideal:</strong>
                          <p className="text-slate-300 leading-relaxed text-[11px]">{fit.underwearAndBraGuide.recommendedBra}</p>
                        </div>
                        {fit.underwearAndBraGuide.braToAvoid && (
                          <div className="bg-[#171a24] p-2.5 rounded-lg border border-rose-500/25 space-y-1">
                            <strong className="text-rose-300 block text-[11px]">🚫 Qué Brasier / Interior EVITAR:</strong>
                            <p className="text-slate-300 leading-relaxed text-[11px]">{fit.underwearAndBraGuide.braToAvoid}</p>
                          </div>
                        )}
                      </div>
                      {fit.underwearAndBraGuide.ownedMatches?.length > 0 && (
                        <div className="text-[11px] text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-lg">
                          <strong>👚 De tu armario: </strong>{fit.underwearAndBraGuide.ownedMatches.join(' • ')}
                        </div>
                      )}
                      {fit.underwearAndBraGuide.suggestedBuyIfMissing && (
                        <div className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-500/20 px-2.5 py-1.5 rounded-lg">
                          <strong>🛒 Sugerencia si no lo tienes: </strong>{fit.underwearAndBraGuide.suggestedBuyIfMissing}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Hairstyle Guide in Modal */}
                  {fit.hairstyleGuide?.recommendedHairstyle && (
                    <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-violet-500/30 space-y-2">
                      <span className="text-xs font-extrabold text-violet-300 flex items-center gap-1.5">
                        <span>💇‍♀️</span>
                        <span>Peinado Recomendado & Qué Peinado Evitar</span>
                      </span>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="bg-[#171a24] p-2.5 rounded-lg border border-violet-500/25 space-y-1">
                          <strong className="text-violet-300 block text-[11px]">💇‍♀️ Peinado ideal:</strong>
                          <p className="text-slate-300 leading-relaxed text-[11px]">{fit.hairstyleGuide.recommendedHairstyle}</p>
                        </div>
                        {fit.hairstyleGuide.hairstyleToAvoid && (
                          <div className="bg-[#171a24] p-2.5 rounded-lg border border-rose-500/25 space-y-1">
                            <strong className="text-rose-300 block text-[11px]">🚫 Peinado a evitar:</strong>
                            <p className="text-slate-300 leading-relaxed text-[11px]">{fit.hairstyleGuide.hairstyleToAvoid}</p>
                          </div>
                        )}
                      </div>
                      {fit.hairstyleGuide.hairAccessoriesTip && (
                        <div className="text-[11px] text-violet-200 bg-violet-500/10 border border-violet-500/20 px-2.5 py-1.5 rounded-lg">
                          <strong>🎀 Accesorio capilar: </strong>{fit.hairstyleGuide.hairAccessoriesTip}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Owned Wardrobe Combinations */}
                  {fit.wardrobeCombinations?.fromOwnedWardrobe?.length > 0 && (
                    <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-[#e0a96d]/25 space-y-1.5">
                      <span className="text-xs font-bold text-[#e0a96d] block">
                        👚 Con qué prendas de TU ARMARIO combinarla:
                      </span>
                      <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                        {fit.wardrobeCombinations.fromOwnedWardrobe.map((combo, i) => (
                          <li key={i}>{combo}</li>
                        ))}
                      </ul>
                      {fit.wardrobeCombinations.suggestedPurchaseToPair && (
                        <p className="text-[11px] text-amber-300/90 pt-1.5 border-t border-slate-800">
                          <strong>✨ Si compras alguna prenda para combinar:</strong> {fit.wardrobeCombinations.suggestedPurchaseToPair}
                        </p>
                      )}
                    </div>
                  )}

                  {/* How to Improve vs What to Avoid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {fit.stylingImprovements?.length > 0 && (
                      <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-emerald-500/25 space-y-1.5">
                        <span className="text-xs font-bold text-emerald-300 block">
                          💡 Cómo mejorar el uso de esta prenda:
                        </span>
                        <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                          {fit.stylingImprovements.map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {fit.whatToAvoid?.length > 0 && (
                      <div className="bg-[#0b0c10] p-3.5 rounded-xl border border-rose-500/30 space-y-1.5">
                        <span className="text-xs font-bold text-rose-300 block">
                          🚫 Qué EVITAR cuando uses esta prenda:
                        </span>
                        <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                          {fit.whatToAvoid.map((avoid, i) => (
                            <li key={i}>{avoid.replace(/^🚫\s*/, '')}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const idToDelete = garment.id;
                    const nameToDelete = garment.name;
                    setActiveFitModalGarmentId(null);
                    handleDeleteGarment(idToDelete, nameToDelete);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Tirar / Eliminar del Armario</span>
                </button>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const label = `${garment.name} (${garment.color || 'Neutro'})`;
                      setActiveFitModalGarmentId(null);
                      handleAskCopilotAboutClothing(label);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-violet-500/15 hover:bg-violet-500/25 text-violet-200 border border-violet-500/35 text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-violet-300" />
                    <span>Consultar en Copilot IA</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveFitModalGarmentId(null)}
                    className="btn-rose-gold text-xs font-bold py-2 px-5 rounded-xl cursor-pointer"
                  >
                    Listo
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        );
      })()}

      <SimilarityDialogModal
        isOpen={Boolean(similarPrompt)}
        title="Posible Similitud"
        description={similarPrompt?.description}
        existingLabel={similarPrompt?.existingLabel}
        existingName={similarPrompt?.existingName || ''}
        existingMeta={similarPrompt?.existingMeta || ''}
        newLabel={similarPrompt?.newLabel}
        newName={similarPrompt?.newName || ''}
        newMeta={similarPrompt?.newMeta || ''}
        onCancel={() => setSimilarPrompt(null)}
        onConfirm={() => {
          if (!similarPrompt?.newName) return;
          if (similarPrompt.kind === 'garment') {
            executeSaveGarment(similarPrompt.newName);
          } else {
            executeSaveOutfit(similarPrompt.newName);
          }
        }}
      />

    </div>
  );
}
