import React, { useState, useEffect, useRef } from 'react';
import {
  MessageSquare,
  Sparkles,
  Send,
  Bot,
  User,
  ShoppingBag,
  Calendar,
  Clock,
  CheckCircle2,
  Trash2,
  ChevronRight,
  Loader2,
  HelpCircle,
  Plus,
  RefreshCw,
  HeartPulse,
  ListPlus,
  Check,
  Zap,
  Tag,
  AlertTriangle,
  Camera,
  X
} from 'lucide-react';
import { parseRoutineWithCopilot, compressImage, analyzeProductImage } from '../utils/geminiService';
import {
  sanitizeHouseholdItem,
  sanitizeHouseholdList,
  sanitizeScheduleList,
  sanitizeSelfCareItem,
  sanitizePetTip,
  defaultBiomechanicalTips,
  extractRoutineProductsFromText,
  sanitizeRoutineProduct,
  areSameRoutineProduct
} from '../utils/sanitizers';
import { getLocalDateString } from '../utils/dateUtils';

export default function CopilotModule({
  geminiApiKey = '',
  householdItems = [],
  setHouseholdItems,
  selfCareActivities = [],
  setSelfCareActivities,
  customTimers = [],
  setCustomTimers,
  schedule = [],
  setSchedule,
  wardrobe = [],
  setWardrobe,
  petData,
  setPetData,
  showToast,
  setActiveModule,
  copilotInitialPrompt = '',
  setCopilotInitialPrompt
}) {
  const [messages, setMessages] = useState(() => {
    if (typeof localStorage !== 'undefined') {
      const saved = localStorage.getItem('aura-copilot-messages');
      if (saved) {
        try {
          return JSON.parse(saved);
        } catch (e) {
          console.error("Error parsing copilot history:", e);
        }
      }
    }
    return [
      {
        id: 'msg-welcome',
        sender: 'copilot',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: `### 👑 ¡Hola! Soy AURA Copilot, tu Asistente de Estilo de Vida & Inteligencia Artificial

Puedo ayudarte a:
1. **Analizar y estructurar cualquier rutina o recomendación** (skincare, entrenamiento, suplementos, hábitos).
2. **Generar listas de compras automáticas** para tu *Comparador de Precios*.
3. **Configurar tu Calendario de Autocuidado** para frecuencias no diarias (un día sí/un día no, 3-4x/semana, etc.).
4. **Crear Temporizadores y Horarios** con un solo clic.

Prueba pegando una rutina o haz clic en cualquiera de las sugerencias rápidas abajo:`,
        actions: {
          products: [
            { name: 'Serum de Retinol Facial 0.3%', category: 'Skincare', notes: 'Renovación nocturna días alternos' },
            { name: 'Crema Concha Nácar Teatrical', category: 'Skincare', notes: 'Aclarado e hidratación profunda' },
            { name: 'Máscara LED Facial de Luz Roja', category: 'Skincare', notes: 'Terapia de colágeno 3-4x/semana' },
            { name: 'Mascarilla Coreana de Arroz', category: 'Skincare', notes: 'Hidratación día por medio' }
          ],
          selfCare: [
            {
              title: 'Máscara LED Roja (12 min)',
              frequency: 'custom',
              daysInterval: 2,
              category: 'skincare',
              notes: 'Sesión de luz roja 10-15 min sobre piel limpia.',
              protocol: '3 a 4 veces por semana en días alternos.'
            },
            {
              title: 'Mascarilla Coreana de Arroz',
              frequency: 'custom',
              daysInterval: 2,
              category: 'skincare',
              notes: 'Aplicar durante 15 minutos un día sí y un día no.',
              protocol: 'Cadencia día por medio para luminosidad.'
            }
          ],
          timers: [
            { name: 'Máscara LED Roja (12 min)', durationSeconds: 720, category: 'skincare', description: 'Fototerapia facial de colágeno.' },
            { name: 'Mascarilla de Arroz (15 min)', durationSeconds: 900, category: 'skincare', description: 'Tiempo de absorción.' }
          ],
          schedule: [
            {
              time: '10:00 PM',
              title: 'Rutina de Skincare Nocturna & Activos Alternos',
              desc: 'Alternancia de activos: Noche A (Retinol) / Noche B (Concha Nácar + Teatrical Aclaradora). Fototerapia LED roja 12 min.',
              tag: 'beauty',
              isRoutine: true
            }
          ]
        },
        executedActions: {
          products: false,
          selfCare: false,
          timers: false,
          schedule: false
        }
      }
    ];
  });

  const [inputPrompt, setInputPrompt] = useState('');
  const [newProductQuickInput, setNewProductQuickInput] = useState('');
  const [newProductOwnedState, setNewProductOwnedState] = useState('to_try'); // 'owned' | 'to_buy' | 'to_try' | 'never'
  const [scheduleActionDrafts, setScheduleActionDrafts] = useState({}); // { [cardKey]: { targetBlockId, stepIndex, productStatuses } }
  const [isProcessing, setIsProcessing] = useState(false);
  const [conflictModal, setConflictModal] = useState(null);
  const messagesEndRef = useRef(null);
  const productPhotoInputRef = useRef(null);

  const defaultTimers = [
    { id: 't-led', title: 'Máscara de Luz LED Roja', duration: 15 * 60 },
    { id: 't-stretch', title: 'Intervalos de Estiramiento', duration: 30 },
    { id: 't-cold', title: 'Compresa Fría / Antifaz de Gel', duration: 3 * 60 }
  ];

  useEffect(() => {
    if (typeof localStorage !== 'undefined') {
      try {
        const slimMessages = (Array.isArray(messages) ? messages : [])
          .slice(-25)
          .map(m => (m && m.imagePreview ? { ...m, imagePreview: null } : m));
        localStorage.setItem('aura-copilot-messages', JSON.stringify(slimMessages));
      } catch (e) {
        console.warn('Could not save copilot messages to localStorage:', e);
      }
    }
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const quickPrompts = [
    {
      label: '👚 Blusa / Playera / Outfit: ¿Qué bra, peinado y combinación usar?',
      text: 'Tengo una blusa con escote en V (y algunas playeras blancas/claras) y me preocupa el brasier y cómo llevarla. ¿Qué ropa interior o bra debo usar y cuál evitar (ej. bras deportivos), qué peinado me quedaría mejor, con qué prendas de mi armario combinarla y qué evitar cuando la use?'
    },
    {
      label: '⏳ Terssura vs. Nivea Crema Corporal (¿Esperar o alternar?)',
      text: 'Tengo Terssura crema corporal y tengo una Nivea crema corporal. ¿Cómo las agrego a mi rutina? ¿Me conviene usar las dos al mismo tiempo o esperar a que se termine una, y cuál es mejor para conservar y comprar la próxima vez?'
    },
    {
      label: '🔄 Shampoos: ¿Conviene alternar o esperar a terminar?',
      text: 'Subí un Shampoo Hidratante / Anticaspa y ya tengo mi Shampoo de Chile y Romero en la ducha. ¿Debo esperar a que se termine o en los shampoos sí conviene alternar? ¿Cuál conservo para comprar la próxima vez?'
    },
    {
      label: '🧴 Compré un producto nuevo: ¿Cómo lo agrego a mi rutina?',
      text: 'Compré este nuevo producto: "Sérum de Niacinamida 10% + Zinc". ¿Cómo, a qué hora y en qué paso de mi rutina diaria me recomiendas agregarlo?'
    },
    {
      label: '🌸 Rutina de Skincare & Activos No Diarios',
      text: 'Módulo de Skincare y Frecuencias No Diarias:\n\nMatriz interactiva de activos nocturnos para evitar sobreexposición: días de Retinol vs. días de Concha Nácar + Teatrical Aclaradora.\n\nTemporizador y recordatorio para la Máscara LED roja (3 a 4 veces por semana, 10-15 minutos).\n\nRecordatorio de Mascarilla Coreana de Arroz (un día sí, un día no).'
    }
  ];

  const handleSendMessage = async (textToSend, imageAttachment = null) => {
    const prompt = (textToSend || inputPrompt).trim();
    if (!prompt || isProcessing) return;

    const userMsg = {
      id: 'msg-' + Date.now(),
      sender: 'user',
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      text: prompt,
      imagePreview: imageAttachment?.previewUrl || null
    };

    setMessages(prev => [...prev, userMsg]);
    setInputPrompt('');
    setIsProcessing(true);

    try {
      showToast('info', 'AURA Copilot Analizando', 'Analizando tu rutina, armario, traslape de productos y recomendaciones...');
      const response = await parseRoutineWithCopilot(prompt, messages, geminiApiKey, {
        schedule,
        householdItems,
        wardrobe,
        imageAttachment
      });

      const botMsg = {
        id: 'msg-' + (Date.now() + 1),
        sender: 'copilot',
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        text: response.replyText,
        actions: response.actions,
        meta: response.meta || null,
        executedActions: {
          productComparison: false,
          products: false,
          selfCare: false,
          timers: false,
          schedule: false
        }
      };

      setMessages(prev => [...prev, botMsg]);
      if (response.meta?.usedFallback && response.meta?.reason === 'missing_key') {
        showToast('warning', 'Modo local (Sin API Key)', 'Configura tu Gemini API Key en Sync para respuestas completas con IA.');
      } else if (response.meta?.usedFallback && response.meta?.reason === 'invalid_key') {
        showToast('error', 'API Key de Gemini inválida', 'Revisa tu clave en la pestaña Sync / Configuración.');
      } else if (response.meta?.usedFallback && response.meta?.reason === 'quota_exceeded') {
        showToast('warning', 'Cuota de Gemini agotada', 'Límite temporal (429) alcanzado; espera unos segundos e intenta de nuevo.');
      } else {
        showToast('success', 'Respuesta Lista', 'AURA Copilot respondió tu consulta.');
      }
    } catch (err) {
      console.error("Copilot error:", err);
      showToast('error', 'Error de Asistente', err.message || 'No se pudo procesar tu mensaje.');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProductPhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || isProcessing) return;
    e.target.value = '';

    try {
      setIsProcessing(true);
      showToast('info', 'Escaneando Producto con IA', 'Identificando el producto de tu foto y comparándolo con tu rutina e inventario...');
      const { base64, mimeType } = await compressImage(file, 700, 0.72);
      const previewUrl = `data:${mimeType};base64,${base64}`;

      let detectedName = newProductQuickInput.trim();
      let detectedNotes = '';

      if (!detectedName) {
        try {
          const visionResult = await analyzeProductImage(base64, mimeType, geminiApiKey);
          if (visionResult?.name && !visionResult.name.includes('Detectado (Sin Clave')) {
            detectedName = visionResult.name;
            detectedNotes = visionResult.notes || '';
          } else {
            const cleanFileName = file.name.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ').trim();
            if (cleanFileName && cleanFileName.length > 2 && !/^(img|dsc|photo|image|whatsapp|screenshot)/i.test(cleanFileName)) {
              detectedName = cleanFileName;
            }
          }
        } catch (visionErr) {
          console.warn('Vision product name fallback:', visionErr);
        }
      }

      setIsProcessing(false);
      const productLabel = detectedName || 'Crema Corporal Nivea Nutritiva';
      const prefixMap = {
        owned: 'Subí la foto de este producto que ya tengo',
        to_buy: 'Subí la foto de este producto por comprar',
        to_try: 'Subí la foto de este producto por probar',
        never: 'Subí la foto de este producto que no quiero usar'
      };
      const prefix = prefixMap[newProductOwnedState] || prefixMap.to_try;
      const extraContext = detectedNotes ? ` (${detectedNotes})` : '';
      const promptToSend = `${prefix}: "${productLabel}"${extraContext}. ¿Cómo lo agrego a mi rutina diaria? Si ya tengo otro producto con la misma función, dime si debo esperar a que se termine el actual para usar este o si conviene alternarlos, y dime en este momento cuál es mejor para conservar y volver a comprar la próxima vez.`;
      setNewProductQuickInput('');
      await handleSendMessage(promptToSend, { base64, mimeType, previewUrl });
    } catch (err) {
      setIsProcessing(false);
      console.error('Error uploading product photo to Copilot:', err);
      showToast('error', 'Error al leer foto', 'No se pudo procesar la imagen del producto.');
    }
  };

  useEffect(() => {
    if (copilotInitialPrompt && copilotInitialPrompt.trim() && !isProcessing) {
      const promptToRun = copilotInitialPrompt.trim();
      if (setCopilotInitialPrompt) {
        setCopilotInitialPrompt('');
      }
      handleSendMessage(promptToRun);
    }
  }, [copilotInitialPrompt]);

  const parseScheduleMinutes = (timeStr = '') => {
    const match = String(timeStr || '').trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!match) return -1;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const period = (match[3] || '').toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  };

  const inferScheduleCategoryFromTime = (timeStr = '', fallbackCat = '') => {
    if (['morning', 'afternoon', 'night'].includes(fallbackCat)) return fallbackCat;
    const raw = String(timeStr || '').trim().toUpperCase();
    if (!raw) return 'morning';
    if (raw.includes('AM')) return 'morning';
    if (raw.includes('PM')) {
      const hour = parseInt(raw.split(':')[0], 10) || 12;
      return (hour < 6 || hour === 12) ? 'afternoon' : 'night';
    }
    const mins = parseScheduleMinutes(raw);
    if (mins >= 0) {
      if (mins < 12 * 60) return 'morning';
      if (mins < 18 * 60) return 'afternoon';
      return 'night';
    }
    return 'morning';
  };

  // Helper for duplicate / similarity detection
  const findItemConflict = (newItemName, existingList, nameKey = 'title', options = {}) => {
    if (!newItemName || !existingList || !Array.isArray(existingList)) return null;

    const normalize = (str) =>
      String(str || '')
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9\s]/g, ' ')
        .trim();

    const cleanNew = normalize(newItemName);
    const newWords = cleanNew.split(/\s+/).filter(w => w.length > 2);
    const stopWords = new Set(['con', 'para', 'del', 'los', 'las', 'una', 'uno', 'por', 'que', 'min', 'sesion', 'rutina', 'crema', 'serum', 'cremas', 'tiempo', 'facial', 'coreana', 'extracto', 'despues', 'cada', 'limpieza', 'higiene']);
    const significantNewWords = newWords.filter(w => !stopWords.has(w));
    const targetCategory = options?.category || null;
    const newMins = options?.time ? parseScheduleMinutes(options.time) : -1;
    const isNewOral = /oral|dental|bucal|cepillado|dientes/.test(cleanNew);
    const isNewPostBreakfast = /desayuno|despues|post/.test(cleanNew) || (newMins >= 510 && newMins < 720);

    for (const item of existingList) {
      if (!item) continue;

      // For schedule blocks, respect time-of-day category so morning/afternoon/night blocks never collide
      if (targetCategory) {
        const itemCat = inferScheduleCategoryFromTime(item.time, item.category);
        if (itemCat !== targetCategory) continue;
      }

      const existingName = normalize(item[nameKey] || item.name || item.title || '');
      if (!existingName) continue;

      // Distinguish wake-up oral hygiene (06:15 AM) from post-breakfast oral hygiene (09:15 AM)
      if (targetCategory === 'morning' && isNewOral && /oral|dental|bucal|cepillado|dientes/.test(existingName)) {
        const itemMins = parseScheduleMinutes(item.time);
        const isExistingPostBreakfast =
          /desayuno|despues|post/.test(normalize(`${item.title || ''} ${item.desc || ''}`)) ||
          (itemMins >= 510 && itemMins < 720);
        if (isNewPostBreakfast !== isExistingPostBreakfast) continue;
      }

      // Direct match or substring inclusion
      if (cleanNew === existingName || cleanNew.includes(existingName) || existingName.includes(cleanNew)) {
        return item;
      }

      // Significant word overlap (e.g. 'arroz', 'retinol', 'nacar', 'led')
      if (significantNewWords.length > 0) {
        const existingWords = new Set(existingName.split(/\s+/).filter(w => w.length > 2));
        const matchCount = significantNewWords.filter(w => existingWords.has(w)).length;
        if (matchCount >= 2 || (significantNewWords.length === 1 && matchCount === 1 && significantNewWords[0].length >= 4)) {
          return item;
        }
      }
    }

    return null;
  };

  // Execution Handlers
  const executeApplyProducts = (msgId, finalProductsToAdd, itemsToReplace = []) => {
    setHouseholdItems(prev => {
      let list = Array.isArray(prev) ? [...prev] : [];
      itemsToReplace.forEach(({ existingId, updatedItem }) => {
        list = list.map(item => item && item.id === existingId ? {
          ...item,
          name: updatedItem.name,
          category: updatedItem.category || item.category,
          repurchaseVerdict: updatedItem.repurchaseVerdict || 'need_to_buy',
          notes: updatedItem.notes ? `${item.notes ? item.notes + ' | ' : ''}${updatedItem.notes}` : item.notes
        } : item);
      });
      return [...list, ...finalProductsToAdd];
    });

    setMessages(prev => (Array.isArray(prev) ? prev : []).map(m => m.id === msgId ? {
      ...m,
      executedActions: { ...(m.executedActions || {}), products: true }
    } : m));

    showToast('success', 'Comparador Actualizado', `Se procesaron ${finalProductsToAdd.length + itemsToReplace.length} insumos en Compras.`);
  };

  const executeApplySelfCare = (msgId, finalActivitiesToAdd, itemsToReplace = []) => {
    setSelfCareActivities(prev => {
      let list = Array.isArray(prev) ? [...prev] : [];
      itemsToReplace.forEach(({ existingId, updatedItem }) => {
        list = list.map(item => item && item.id === existingId ? {
          ...item,
          title: updatedItem.title,
          frequency: updatedItem.frequency || item.frequency,
          customValue: updatedItem.customValue || item.customValue,
          customUnit: updatedItem.customUnit || item.customUnit,
          daysInterval: updatedItem.daysInterval || item.daysInterval,
          category: updatedItem.category || item.category,
          notes: updatedItem.notes || item.notes,
          protocol: updatedItem.protocol || item.protocol
        } : item);
      });
      return [...list, ...finalActivitiesToAdd];
    });

    setMessages(prev => (Array.isArray(prev) ? prev : []).map(m => m.id === msgId ? {
      ...m,
      executedActions: { ...(m.executedActions || {}), selfCare: true }
    } : m));

    showToast('success', 'Autocuidado Actualizado', `Se procesaron ${finalActivitiesToAdd.length + itemsToReplace.length} actividades de autocuidado.`);
  };

  const executeApplyTimers = (msgId, finalTimersToAdd, itemsToReplace = []) => {
    setCustomTimers(prev => {
      let list = Array.isArray(prev) ? [...prev] : [];
      itemsToReplace.forEach(({ existingId, updatedItem }) => {
        const exists = list.some(t => t && t.id === existingId);
        const updated = {
          id: existingId,
          title: updatedItem.title,
          duration: updatedItem.duration,
          durationSeconds: updatedItem.duration,
          category: updatedItem.category || 'skincare',
          description: updatedItem.description || ''
        };
        if (exists) {
          list = list.map(t => t && t.id === existingId ? updated : t);
        } else {
          list.push(updated);
        }
      });
      return [...list, ...finalTimersToAdd];
    });

    setMessages(prev => (Array.isArray(prev) ? prev : []).map(m => m.id === msgId ? {
      ...m,
      executedActions: { ...(m.executedActions || {}), timers: true }
    } : m));

    showToast('success', 'Temporizadores Listos', `Se procesaron ${finalTimersToAdd.length + itemsToReplace.length} temporizadores.`);
  };

  const persistJsonSafely = (key, data) => {
    try {
      localStorage.setItem(key, JSON.stringify(data));
      localStorage.setItem('aura-last-updated', Date.now().toString());
    } catch (e) {
      console.warn(`Could not persist ${key}:`, e);
    }
  };

  const normalizeCopilotText = (str = '') =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

  const normalizeRoutineStatusValue = (rawStatus) => {
    const s = String(rawStatus || '').toLowerCase().trim();
    if (s === 'avoid' || s === 'never' || s === 'no') return 'never';
    if (s === 'to_buy' || s === 'need_to_buy' || s === 'running_low') return 'to_buy';
    if (s === 'to_try' || s === 'maybe') return 'to_try';
    return 'owned';
  };

  const ROUTINE_STATUS_TO_VERDICT = {
    owned: 'yes',
    to_buy: 'need_to_buy',
    to_try: 'maybe',
    never: 'no'
  };

  const inferCopilotCatalogCategory = (prodName = '', contextText = '') => {
    const ctx = normalizeCopilotText(`${prodName} ${contextText}`);
    if (/hilo dental|pasta dental|enjuague bucal|cepillo dental|raspador lingual|dental|bucal|oral/i.test(ctx)) return 'Dental';
    if (/cabello|pelo|capilar|shampoo|acondicionador|puntas|frizz|termoprotector|aceite.*almendras/i.test(ctx)) return 'Cabello';
    if (/desodorante|perspirex|jabon|higiene|corporal/i.test(ctx)) return 'Higiene';
    if (/vitamina|magnesio|omega|colageno|biotina|suplemento|proteina|creatina/i.test(ctx)) return 'Suplementos';
    if (/perr|mona|mascota/i.test(ctx)) return 'Mascota';
    return 'Skincare';
  };

  const parseNumberedSteps = (rawDesc = '') => {
    const text = String(rawDesc || '').trim();
    if (!text) return [];
    const markerRegex = /(?:^|\n|\s)(\d{1,2})\.\s+(?=\S)/g;
    const markers = [];
    let m;
    while ((m = markerRegex.exec(text)) !== null) {
      const num = parseInt(m[1], 10);
      const matchStart = m.index + (m[0].startsWith(m[1]) ? 0 : 1);
      markers.push({ num, start: matchStart, contentStart: m.index + m[0].length });
    }
    const seqMarkers = [];
    let expected = 1;
    for (const mk of markers) {
      if (mk.num === expected) {
        seqMarkers.push(mk);
        expected += 1;
      }
    }
    if (seqMarkers.length < 2) return [];
    return seqMarkers.map((curr, i) => {
      const next = seqMarkers[i + 1];
      return {
        index: i,
        stepNumber: curr.num,
        text: text.slice(curr.contentStart, next ? next.start : text.length).trim()
      };
    });
  };

  const findBestMatchingScheduleBlock = (schAction, prodNames = []) => {
    const safeSched = sanitizeScheduleList(schedule);
    if (safeSched.length === 0) return null;

    const titleDescNorm = normalizeCopilotText(`${schAction?.title || ''} ${schAction?.desc || ''}`);
    const hintText = normalizeCopilotText(`${schAction?.title || ''} ${schAction?.desc || ''} ${prodNames.join(' ')}`);
    const actionCat = inferScheduleCategoryFromTime(schAction?.time, schAction?.category);
    const actionMins = parseScheduleMinutes(schAction?.time || '');

    const isOralHabit = /higiene\s+(oral|dental|bucal)|limpieza\s+(oral|dental|bucal)|cepillado|dientes|hilo\s+dental|pasta\s+dental|enjuague\s+bucal|raspador\s+lingual/i.test(hintText);
    const isStandaloneHabit =
      isOralHabit ||
      /estiramiento|meditaci|caminata|ejercicio|entrenamiento|pausa\s+activa|hidrataci|tomar\s+agua|descanso|lectura|sueno|dormir|desayuno|comida|cena|merienda|te\s+verde|hora\s+del\s+te/i.test(titleDescNorm);

    // 1. Direct conflict/title match scoped to the same time-of-day category
    if (schAction?.title) {
      const byTitle = findItemConflict(schAction.title, safeSched, 'title', {
        category: actionCat,
        time: schAction?.time
      });
      if (byTitle) return byTitle;
    }

    // 2. For oral hygiene specifically: only match an existing oral block in the SAME meal/time-of-day slot; otherwise create a new block!
    if (isOralHabit) {
      const isOralBlock = (s) =>
        /higiene\s+(oral|dental|bucal)|limpieza\s+(oral|dental|bucal)|cepillado|dientes|hilo\s+dental/i.test(
          normalizeCopilotText(`${s.title || ''} ${s.desc || ''}`)
        );
      if (actionCat === 'morning') {
        const isPostBreakfast = /desayuno|despues|post/i.test(titleDescNorm) || actionMins >= 510;
        const matchedMorningOral = safeSched.find(s => {
          if (inferScheduleCategoryFromTime(s.time, s.category) !== 'morning' || !isOralBlock(s)) return false;
          const sMins = parseScheduleMinutes(s.time || '');
          const sIsPostBreakfast =
            /desayuno|despues|post/i.test(normalizeCopilotText(`${s.title || ''} ${s.desc || ''}`)) || sMins >= 510;
          return sIsPostBreakfast === isPostBreakfast;
        });
        return matchedMorningOral || null;
      }
      const sameSlotOral = safeSched.find(
        s => inferScheduleCategoryFromTime(s.time, s.category) === actionCat && isOralBlock(s)
      );
      return sameSlotOral || null;
    }

    // 3. For other standalone new habits (exercise, stretching, tea, walk, etc.) or explicit isNewBlock:
    //    do NOT hijack Skin care mañana / Noche & Skincare rotativo — return null so Copilot creates a new block!
    if (schAction?.isNewBlock === true || isStandaloneHabit) {
      return null;
    }

    const isHair = /cabello|pelo|capilar|puntas|frizz|termoprotector|shampoo|acondicionador/i.test(hintText);
    const isSupplement = /vitamina|magnesio|omega|colageno|biotina|suplemento|proteina|creatina|calcio|probiotico/i.test(hintText);
    const isBeautyOrSkincare = /skin|rostro|facial|serum|suero|crema|protector\s+solar|bloqueador|fps|spf|retinol|concha\s+nacar|teatrical|limpiador|tonico|contorno|ojeras|rodillo|mascarilla|corporal|ducha|urea|exfoliante/i.test(hintText);

    // 4. Hair product -> prefer block that explicitly mentions "cabello" in its steps or morning routine
    if (isHair) {
      const withHairStep = safeSched.find(s => /cabello|puntas|frizz/i.test(`${s.title || ''} ${s.desc || ''}`));
      if (withHairStep) return withHairStep;
    }

    // 5. Supplement -> prefer supplement/breakfast or magnesium night block
    if (isSupplement) {
      const suppBlock = safeSched.find(
        s =>
          inferScheduleCategoryFromTime(s.time, s.category) === actionCat &&
          /suplement|desayuno|magnesio/i.test(normalizeCopilotText(`${s.title || ''} ${s.desc || ''}`))
      );
      if (suppBlock) return suppBlock;
    }

    // 6. Match by exact time ONLY when compatible with beauty/skincare or same category
    if (schAction?.time && isBeautyOrSkincare) {
      const byTime = safeSched.find(s => String(s.time || '').trim().toLowerCase() === String(schAction.time).trim().toLowerCase());
      if (byTime) return byTime;
    }

    // 7. Match by morning/night skincare block ONLY for actual skincare/beauty products
    if (isBeautyOrSkincare) {
      if (actionCat === 'night' || /noche|nocturn|retinol|pm|dormir|concha nacar/i.test(hintText)) {
        const nightBlock = safeSched.find(s => s.category === 'night' && /skin|rostro|noche|facial/i.test(`${s.title} ${s.desc}`));
        if (nightBlock) return nightBlock;
      } else {
        const morningBlock = safeSched.find(s => s.category === 'morning' && /skin|rostro|facial|ma[nñ]ana|ducha/i.test(`${s.title} ${s.desc}`));
        if (morningBlock) return morningBlock;
      }
    }

    // Default: create a clean new block instead of blindly stuffing into safeSched[0]
    return null;
  };

  const findBestStepInBlock = (block, prodNames = [], descHint = '') => {
    if (!block) return null;
    const steps = parseNumberedSteps(block.desc || '');
    if (steps.length < 2) return null;

    const query = normalizeCopilotText(`${prodNames.join(' ')} ${descHint}`);
    if (/cabello|pelo|capilar|puntas|frizz|termoprotector|shampoo|acondicionador/i.test(query)) {
      const hairStep = steps.find(st => /cabello|pelo|puntas|frizz|cepillo/i.test(normalizeCopilotText(st.text)));
      if (hairStep) return hairStep.index;
    }
    if (/protector\s+solar|bloqueador|fps|spf/i.test(query) && !/cabello|pelo|capilar/i.test(query)) {
      const spfStep = steps.find(st => /protector|fps|sella|protege/i.test(normalizeCopilotText(st.text)));
      if (spfStep) return spfStep.index;
    }
    if (/ojos|ojeras|cafeina|contorno/i.test(query)) {
      const eyeStep = steps.find(st => /ojos|ojeras|contorno|cafeina/i.test(normalizeCopilotText(st.text)));
      if (eyeStep) return eyeStep.index;
    }
    if (/limpiador|lavar|jabon|espuma|micelar/i.test(query)) {
      const cleanStep = steps.find(st => /lava|limpia|limpiador|rostro/i.test(normalizeCopilotText(st.text)));
      if (cleanStep) return cleanStep.index;
    }
    if (/rodillo|hielo|icing|frio|gua sha/i.test(query)) {
      const iceStep = steps.find(st => /icing|hielo|rodillo|drenar/i.test(normalizeCopilotText(st.text)));
      if (iceStep) return iceStep.index;
    }
    return null;
  };

  const syncProductsIntoCatalog = (prodsList = [], routineTitle = '') => {
    const idByNormName = {};
    if (!setHouseholdItems || !Array.isArray(prodsList) || prodsList.length === 0) return idByNormName;

    const currentCatalog = sanitizeHouseholdList(householdItems);
    const updatedCatalog = [...currentCatalog];

    prodsList.forEach(p => {
      if (!p || !p.name) return;
      const cleanName = String(p.name).trim();
      const normName = normalizeCopilotText(cleanName);
      if (!normName) return;
      const normStatus = normalizeRoutineStatusValue(p.status);
      const mappedVerdict = ROUTINE_STATUS_TO_VERDICT[normStatus] || 'yes';

      const existingIdx = updatedCatalog.findIndex(
        h => h && normalizeCopilotText(h.name) === normName
      );
      if (existingIdx >= 0) {
        updatedCatalog[existingIdx] = {
          ...updatedCatalog[existingIdx],
          repurchaseVerdict: mappedVerdict
        };
        idByNormName[normName] = updatedCatalog[existingIdx].id;
      } else {
        const newItem = sanitizeHouseholdItem({
          id: 'item-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
          name: cleanName,
          category: p.category || inferCopilotCatalogCategory(cleanName, routineTitle),
          stores: [],
          pendingStores: [],
          subproducts: [],
          favoriteVariety: '',
          varietyOpinions: {},
          preferredStore: '',
          repurchaseVerdict: mappedVerdict,
          notes: p.notes || `Agregado desde AURA Copilot (${routineTitle || 'Rutina Diaria'}).`
        });
        if (newItem) {
          updatedCatalog.unshift(newItem);
          idByNormName[normName] = newItem.id;
        }
      }
    });

    setHouseholdItems(updatedCatalog);
    persistJsonSafely('aura-household', updatedCatalog);
    return idByNormName;
  };

  const executeApplySchedule = (msgId, finalScheduleToAdd, itemsToReplace = []) => {
    // Sync all products from added/merged blocks into the Catalog (householdItems) immediately
    const allProdsToSync = [
      ...itemsToReplace.flatMap(r => Array.isArray(r.updatedItem?.products) ? r.updatedItem.products : []),
      ...finalScheduleToAdd.flatMap(a => Array.isArray(a?.products) ? a.products : [])
    ];
    const catalogIdsMap = syncProductsIntoCatalog(allProdsToSync, itemsToReplace[0]?.updatedItem?.title || finalScheduleToAdd[0]?.title || '');

    setSchedule(prev => {
      let list = sanitizeScheduleList(prev);
      itemsToReplace.forEach(({ existingId, updatedItem, preserveExistingDesc = false }) => {
        const targetIdStr = String(existingId);
        list = list.map(s => {
          if (!s || String(s.id) !== targetIdStr) return s;
          const baseProds = Array.isArray(s.products)
            ? [...s.products]
            : extractRoutineProductsFromText(s.desc, s.title);
          const incomingProds = Array.isArray(updatedItem.products) ? updatedItem.products : [];

          incomingProds.forEach(inc => {
            if (!inc || !inc.name) return;
            const normInc = normalizeCopilotText(inc.name);
            const normStatus = normalizeRoutineStatusValue(inc.status);
            const linkedHId = inc.householdItemId || catalogIdsMap[normInc] || '';
            const hasStep = inc.stepIndex !== undefined && inc.stepIndex !== null && Number.isFinite(Number(inc.stepIndex));
            const resolvedStepIdx = hasStep ? Math.max(0, Math.floor(Number(inc.stepIndex))) : undefined;

            const existingIdx = baseProds.findIndex(
              bp => bp && (normalizeCopilotText(bp.name) === normInc || areSameRoutineProduct(bp.name, inc.name))
            );
            if (existingIdx >= 0) {
              baseProds[existingIdx] = sanitizeRoutineProduct({
                ...baseProds[existingIdx],
                name: inc.name.length >= baseProds[existingIdx].name.length ? inc.name : baseProds[existingIdx].name,
                status: normStatus,
                manualOverride: true,
                ...(resolvedStepIdx !== undefined ? { stepIndex: resolvedStepIdx } : {}),
                ...(linkedHId ? { householdItemId: linkedHId } : {})
              });
            } else {
              baseProds.push(
                sanitizeRoutineProduct({
                  ...inc,
                  status: normStatus,
                  manualOverride: true,
                  ...(resolvedStepIdx !== undefined ? { stepIndex: resolvedStepIdx } : {}),
                  ...(linkedHId ? { householdItemId: linkedHId } : {})
                }, baseProds.length)
              );
            }
          });

          // Preserve numbered steps in existing s.desc so Copilot never wipes out the user's detailed step-by-step routine!
          const existingHasSteps = parseNumberedSteps(s.desc || '').length >= 2;
          const nextDesc = (preserveExistingDesc || existingHasSteps)
            ? (s.desc || updatedItem.desc || '')
            : (updatedItem.desc || s.desc);

          return {
            ...s,
            time: preserveExistingDesc ? s.time : (updatedItem.time || s.time),
            title: preserveExistingDesc ? s.title : (updatedItem.title || s.title),
            desc: nextDesc,
            tag: updatedItem.tag || s.tag,
            routineStatus: preserveExistingDesc ? (s.routineStatus || 'active') : (updatedItem.routineStatus || s.routineStatus || 'active'),
            products: baseProds.filter(Boolean),
            isRoutine: updatedItem.isRoutine !== undefined ? updatedItem.isRoutine : s.isRoutine
          };
        });
      });

      const enrichedNewBlocks = finalScheduleToAdd.map(blk => ({
        ...blk,
        products: (Array.isArray(blk.products) ? blk.products : []).map((p, idx) => {
          const linkedHId = p.householdItemId || catalogIdsMap[normalizeCopilotText(p.name)] || '';
          return sanitizeRoutineProduct({
            ...p,
            status: normalizeRoutineStatusValue(p.status),
            manualOverride: true,
            ...(linkedHId ? { householdItemId: linkedHId } : {})
          }, idx);
        }).filter(Boolean)
      }));

      const finalCleanList = sanitizeScheduleList([...list, ...enrichedNewBlocks]);
      persistJsonSafely('aura-schedule', finalCleanList);
      return finalCleanList;
    });

    setMessages(prev => (Array.isArray(prev) ? prev : []).map(m => m.id === msgId ? {
      ...m,
      executedActions: { ...(m.executedActions || {}), schedule: true, products: true }
    } : m));

    const newCount = finalScheduleToAdd.length;
    const updatedCount = itemsToReplace.length;
    const summaryParts = [];
    if (newCount > 0) summaryParts.push(`${newCount} bloque${newCount > 1 ? 's' : ''} nuevo${newCount > 1 ? 's' : ''}`);
    if (updatedCount > 0) summaryParts.push(`${updatedCount} bloque${updatedCount > 1 ? 's' : ''} actualizado${updatedCount > 1 ? 's' : ''}`);

    showToast(
      'success',
      '✅ Rutina y Catálogo Actualizados',
      summaryParts.length > 0
        ? `Se integraron ${summaryParts.join(' y ')} en tu Rutina Diaria y se sincronizaron los productos en tu Catálogo.`
        : `Se integraron los productos en tu Rutina Diaria y se guardaron con su estado en tu Catálogo.`
    );
  };

  // Interactive integration directly from the Copilot Schedule/Product card (respects user-chosen block, step & status!)
  const handleIntegrateInteractiveSchedule = (msgId, effectiveScheduleList = []) => {
    if (!Array.isArray(effectiveScheduleList) || effectiveScheduleList.length === 0) return;

    const safeSched = sanitizeScheduleList(schedule);
    const itemsToReplace = [];
    const newBlocksToAdd = [];

    effectiveScheduleList.forEach((sch, schIdx) => {
      const cardKey = `${msgId}-${schIdx}`;
      const draft = scheduleActionDrafts[cardKey] || {};
      const rawProducts = Array.isArray(sch.resolvedProducts) ? sch.resolvedProducts : [];

      const autoBlock = findBestMatchingScheduleBlock(sch, rawProducts.map(p => p.name));
      const targetBlockId = draft.targetBlockId !== undefined
        ? draft.targetBlockId
        : (autoBlock ? String(autoBlock.id) : '__new__');

      const selectedExistingBlock = targetBlockId !== '__new__'
        ? safeSched.find(s => String(s.id) === String(targetBlockId))
        : null;

      const autoStep = selectedExistingBlock
        ? findBestStepInBlock(selectedExistingBlock, rawProducts.map(p => p.name), sch.desc || '')
        : null;

      const chosenStepIndex = draft.stepIndex !== undefined
        ? (draft.stepIndex === '' || draft.stepIndex === null ? null : Number(draft.stepIndex))
        : autoStep;

      const finalProducts = rawProducts.map((pt, pIdx) => {
        const pKey = normalizeCopilotText(pt.name) || `p-${pIdx}`;
        const chosenStatus = draft.productStatuses?.[pKey] || normalizeRoutineStatusValue(pt.status);
        return sanitizeRoutineProduct({
          id: 'rp-' + Date.now() + '-' + schIdx + '-' + pIdx,
          name: pt.name,
          status: chosenStatus,
          manualOverride: true,
          ...(selectedExistingBlock && chosenStepIndex !== null && Number.isFinite(chosenStepIndex)
            ? { stepIndex: chosenStepIndex }
            : {})
        }, pIdx);
      }).filter(Boolean);

      if (selectedExistingBlock) {
        itemsToReplace.push({
          existingId: selectedExistingBlock.id,
          preserveExistingDesc: true,
          updatedItem: {
            ...sch,
            title: selectedExistingBlock.title,
            time: selectedExistingBlock.time,
            products: finalProducts
          }
        });
      } else {
        const timeStr = typeof sch.time === 'string' && sch.time.trim() ? sch.time : '08:00 AM';
        const resolvedCat = inferScheduleCategoryFromTime(timeStr, sch.category);
        newBlocksToAdd.push({
          id: 'sch-' + Date.now() + '-' + schIdx + '-' + Math.random().toString(36).substr(2, 4),
          time: timeStr,
          title: sch.title || 'Bloque de Rutina',
          desc: sch.desc || `Integrar: ${finalProducts.map(p => p.name).join(', ')}.`,
          category: resolvedCat,
          completed: false,
          tag: sch.tag || 'routine',
          routineStatus: sch.routineStatus === 'idea' ? 'idea' : 'active',
          products: finalProducts,
          isRoutine: true
        });
      }
    });

    executeApplySchedule(msgId, newBlocksToAdd, itemsToReplace);
  };

  const handleAddPetGuide = (msgId, petGuideTips) => {
    if (!setPetData || !Array.isArray(petGuideTips) || petGuideTips.length === 0) return;

    const newTips = petGuideTips.map(t => sanitizePetTip({
      id: 'tip-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
      title: t.title || 'Recomendación',
      category: t.category || 'care',
      icon: t.icon || '🐾',
      content: t.content || t.desc || '',
      isDefault: false,
      createdAt: getLocalDateString()
    })).filter(Boolean);

    setPetData(prev => {
      const existing = (prev?.customTips && Array.isArray(prev.customTips) && prev.customTips.length > 0)
        ? prev.customTips
        : defaultBiomechanicalTips;
      return {
        ...prev,
        customTips: [...existing, ...newTips]
      };
    });

    setMessages(prev => (Array.isArray(prev) ? prev : []).map(m => m.id === msgId ? {
      ...m,
      executedActions: { ...(m.executedActions || {}), petGuide: true }
    } : m));

    if (showToast) {
      showToast('success', 'Guía de Mona Actualizada', `Se agregaron ${newTips.length} recomendaciones a la sección de Mona.`);
    }
  };

  const handleConfirmConflictResolution = () => {
    if (!conflictModal) return;

    const { msgId, type, conflicts, cleanItems } = conflictModal;
    const finalItemsToAdd = [...cleanItems];
    const itemsToReplace = [];

    conflicts.forEach(conf => {
      if (conf.resolution === 'replace') {
        itemsToReplace.push({
          existingId: conf.existingItem.id,
          updatedItem: conf.newItem
        });
      } else if (conf.resolution === 'keep_both') {
        finalItemsToAdd.push(conf.newItem);
      }
      // If 'skip', do not add or replace
    });

    if (type === 'products') {
      executeApplyProducts(msgId, finalItemsToAdd, itemsToReplace);
    } else if (type === 'selfCare') {
      executeApplySelfCare(msgId, finalItemsToAdd, itemsToReplace);
    } else if (type === 'timers') {
      executeApplyTimers(msgId, finalItemsToAdd, itemsToReplace);
    } else if (type === 'schedule') {
      executeApplySchedule(msgId, finalItemsToAdd, itemsToReplace);
    }

    setConflictModal(null);
  };

  // Action Initiators with duplicate / similarity detection
  const handleAddProductsToComparator = (msgId, products = []) => {
    if (!products || !Array.isArray(products) || products.length === 0) return;

    const preparedItems = products
      .filter(p => p && (typeof p === 'object' || typeof p === 'string'))
      .map(p => {
        const itemObj = typeof p === 'string' ? { name: p } : p;
        const validStores = (Array.isArray(itemObj.stores) ? itemObj.stores : [])
          .filter(s => s && typeof s === 'object')
          .map(s => {
            const price = parseFloat(s.price) || 0;
            const quantity = parseFloat(s.quantity) || 1;
            return {
              storeName: s.storeName || s.name || s.store || 'Amazon',
              price: price,
              quantity: quantity,
              unitPrice: quantity > 0 ? price / quantity : 0
            };
          })
          .filter(s => s.price > 0 && s.quantity > 0);

        const rawItem = {
          id: 'item-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
          name: typeof itemObj.name === 'string' ? itemObj.name : (itemObj.name?.title || itemObj.name?.name || 'Producto'),
          category: typeof itemObj.category === 'string' ? itemObj.category : 'Skincare',
          stores: validStores,
          preferredStore: validStores[0]?.storeName || '',
          repurchaseVerdict: ['yes', 'need_to_buy', 'running_low', 'buy_later', 'maybe', 'no'].includes(itemObj.repurchaseVerdict)
            ? itemObj.repurchaseVerdict
            : 'need_to_buy',
          notes: typeof itemObj.notes === 'string' ? itemObj.notes : (Array.isArray(itemObj.notes) ? itemObj.notes.join('. ') : 'Agregado automáticamente por AURA Copilot.')
        };

        return sanitizeHouseholdItem(rawItem);
      })
      .filter(Boolean);

    const conflicts = [];
    const cleanItems = [];

    preparedItems.forEach(newItem => {
      const existing = findItemConflict(newItem.name, householdItems, 'name');
      if (existing) {
        conflicts.push({
          id: newItem.id,
          newItem,
          existingItem: existing,
          resolution: 'replace'
        });
      } else {
        cleanItems.push(newItem);
      }
    });

    if (conflicts.length > 0) {
      setConflictModal({
        msgId,
        type: 'products',
        title: 'Insumos y Compras',
        conflicts,
        cleanItems
      });
    } else {
      executeApplyProducts(msgId, cleanItems, []);
    }
  };

  const handleAddSelfCareToCalendar = (msgId, selfCareList = []) => {
    if (!selfCareList || !Array.isArray(selfCareList) || selfCareList.length === 0) return;

    const preparedItems = selfCareList
      .filter(sc => sc && (typeof sc === 'object' || typeof sc === 'string'))
      .map(sc => {
        const scObj = typeof sc === 'string' ? { title: sc } : sc;
        const interval = parseInt(scObj.daysInterval, 10) || 2;
        const rawSc = {
          id: 'sc-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
          title: typeof scObj.title === 'string' ? scObj.title : (scObj.title?.name || 'Actividad de Autocuidado'),
          frequency: 'custom',
          customValue: interval,
          customUnit: 'days',
          daysInterval: interval,
          lastCompletedDate: getLocalDateString(),
          category: scObj.category === 'skincare' ? 'beauty' : (scObj.category || 'beauty'),
          notes: typeof scObj.notes === 'string' ? scObj.notes : (Array.isArray(scObj.notes) ? scObj.notes.join('. ') : ''),
          protocol: typeof scObj.protocol === 'string' ? scObj.protocol : 'Cadencia configurada por AURA Copilot.'
        };
        return sanitizeSelfCareItem(rawSc);
      })
      .filter(Boolean);

    const conflicts = [];
    const cleanItems = [];

    preparedItems.forEach(newItem => {
      const existing = findItemConflict(newItem.title, selfCareActivities, 'title');
      if (existing) {
        conflicts.push({
          id: newItem.id,
          newItem,
          existingItem: existing,
          resolution: 'replace'
        });
      } else {
        cleanItems.push(newItem);
      }
    });

    if (conflicts.length > 0) {
      setConflictModal({
        msgId,
        type: 'selfCare',
        title: 'Autocuidado Periódico',
        conflicts,
        cleanItems
      });
    } else {
      executeApplySelfCare(msgId, cleanItems, []);
    }
  };

  const handleAddTimers = (msgId, timersList = []) => {
    if (!timersList || !Array.isArray(timersList) || timersList.length === 0) return;

    const allKnownTimers = [
      ...defaultTimers,
      ...(Array.isArray(customTimers) ? customTimers : [])
    ];

    const preparedItems = timersList
      .filter(t => t && (typeof t === 'object' || typeof t === 'string'))
      .map(t => {
        const tObj = typeof t === 'string' ? { title: t } : t;
        const durationSecs = parseInt(tObj.duration || tObj.durationSeconds, 10) || 600;
        const tName = typeof tObj.name === 'string' ? tObj.name : (typeof tObj.title === 'string' ? tObj.title : 'Temporizador');
        return {
          id: 'timer-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
          title: tName,
          name: tName,
          duration: durationSecs,
          durationSeconds: durationSecs,
          category: typeof tObj.category === 'string' ? tObj.category : 'skincare',
          description: typeof tObj.description === 'string' ? tObj.description : 'Configurado por AURA Copilot.'
        };
      });

    const conflicts = [];
    const cleanItems = [];

    preparedItems.forEach(newItem => {
      const existing = findItemConflict(newItem.title, allKnownTimers, 'title');
      if (existing) {
        conflicts.push({
          id: newItem.id,
          newItem,
          existingItem: existing,
          resolution: 'replace'
        });
      } else {
        cleanItems.push(newItem);
      }
    });

    if (conflicts.length > 0) {
      setConflictModal({
        msgId,
        type: 'timers',
        title: 'Temporizadores',
        conflicts,
        cleanItems
      });
    } else {
      executeApplyTimers(msgId, cleanItems, []);
    }
  };

  const handleAddScheduleBlock = (msgId, scheduleList = []) => {
    if (!scheduleList || !Array.isArray(scheduleList) || scheduleList.length === 0) return;

    const preparedItems = scheduleList
      .filter(s => s && (typeof s === 'object' || typeof s === 'string'))
      .map(s => {
        const sObj = typeof s === 'string' ? { title: s } : s;
        const timeStr = typeof sObj.time === 'string' ? sObj.time : '10:00 PM';
        // Infer category from time
        let cat = 'night';
        if (timeStr.includes('AM')) {
          cat = 'morning';
        } else {
          const hour = parseInt(timeStr.split(':')[0], 10) || 12;
          cat = (hour < 6 || hour === 12) ? 'afternoon' : 'night';
        }

        const titleStr = typeof sObj.title === 'string' ? sObj.title : 'Bloque de Rutina';
        const descStr = typeof sObj.desc === 'string' ? sObj.desc : (typeof sObj.notes === 'string' ? sObj.notes : 'Configurado por AURA Copilot');
        const extractedProds = extractRoutineProductsFromText(descStr, titleStr);
        const explicitToAdd = Array.isArray(sObj.productsToAdd)
          ? sObj.productsToAdd.map((p, idx) => sanitizeRoutineProduct(p, idx)).filter(Boolean)
          : [];
        const mergedProds = [...extractedProds];
        explicitToAdd.forEach(ep => {
          const idx = mergedProds.findIndex(mp => mp.name.toLowerCase().trim() === ep.name.toLowerCase().trim());
          if (idx >= 0) {
            mergedProds[idx] = { ...mergedProds[idx], status: ep.status || 'owned', manualOverride: true };
          } else {
            mergedProds.push({ ...ep, manualOverride: true });
          }
        });

        return {
          id: 'sch-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
          time: timeStr,
          title: titleStr,
          desc: descStr,
          category: typeof sObj.category === 'string' ? sObj.category : cat,
          completed: false,
          tag: typeof sObj.tag === 'string' ? sObj.tag : 'beauty',
          routineStatus: sObj.routineStatus === 'idea' ? 'idea' : 'active',
          products: mergedProds,
          hasProductsToAdd: explicitToAdd.length > 0,
          isRoutine: sObj.isRoutine !== undefined ? Boolean(sObj.isRoutine) : true
        };
      });

    const conflicts = [];
    const cleanItems = [];
    const directMerges = [];

    preparedItems.forEach(newItem => {
      const existing = findItemConflict(newItem.title, schedule, 'title', {
        category: newItem.category,
        time: newItem.time
      });
      if (existing) {
        if (newItem.hasProductsToAdd) {
          directMerges.push({
            existingId: existing.id,
            updatedItem: newItem
          });
        } else {
          conflicts.push({
            id: newItem.id,
            newItem,
            existingItem: existing,
            resolution: 'replace'
          });
        }
      } else {
        cleanItems.push(newItem);
      }
    });

    if (conflicts.length > 0) {
      setConflictModal({
        msgId,
        type: 'schedule',
        title: 'Horario Diario',
        conflicts,
        cleanItems: [...cleanItems]
      });
      if (directMerges.length > 0) {
        executeApplySchedule(msgId, [], directMerges);
      }
    } else {
      executeApplySchedule(msgId, cleanItems, directMerges);
    }
  };

  const handleApplyProductComparison = (msgId, comparison, scheduleActions = [], productActions = []) => {
    if (!comparison) return;

    // 1. Update or add products in householdItems with winner/loser repurchase verdicts
    const itemsToProcess = [];
    if (comparison.winnerProduct?.name) {
      itemsToProcess.push({
        name: comparison.winnerProduct.name,
        category: (comparison.categoryLabel || '').toLowerCase().includes('capilar') ? 'Higiene' : 'Skincare',
        repurchaseVerdict: comparison.winnerProduct.verdict || 'yes',
        notes: `🏆 Conservar y volver a comprar la próxima vez: ${comparison.winnerProduct.reason || ''}`
      });
    }
    if (comparison.loserProduct?.name) {
      itemsToProcess.push({
        name: comparison.loserProduct.name,
        category: (comparison.categoryLabel || '').toLowerCase().includes('capilar') ? 'Higiene' : 'Skincare',
        repurchaseVerdict: comparison.loserProduct.verdict || (comparison.strategy === 'alternate' ? 'yes' : 'no'),
        notes: comparison.strategy === 'wait_until_finished'
          ? `⏳ Terminar envase sin usar ambos al mismo tiempo. ${comparison.loserProduct.reason || ''}`
          : `🔄 Alternar en rutina: ${comparison.loserProduct.reason || ''}`
      });
    }

    if (itemsToProcess.length > 0 && setHouseholdItems) {
      setHouseholdItems(prev => {
        let list = Array.isArray(prev) ? [...prev] : [];
        itemsToProcess.forEach(prod => {
          const existing = findItemConflict(prod.name, list, 'name');
          if (existing) {
            list = list.map(it => it && it.id === existing.id ? {
              ...it,
              repurchaseVerdict: prod.repurchaseVerdict,
              notes: prod.notes
            } : it);
          } else {
            const sanitized = sanitizeHouseholdItem({
              id: 'item-' + Date.now() + '-' + Math.random().toString(36).substr(2, 4),
              name: prod.name,
              category: prod.category,
              stores: [],
              preferredStore: '',
              repurchaseVerdict: prod.repurchaseVerdict,
              notes: prod.notes
            });
            if (sanitized) list.push(sanitized);
          }
        });
        persistJsonSafely('aura-household', list);
        return list;
      });
    }

    // 2. Also apply the schedule block update directly (preserving numbered steps & chosen statuses)
    if (Array.isArray(scheduleActions) && scheduleActions.length > 0) {
      const preparedForInteractive = scheduleActions.map(sch => ({
        ...sch,
        resolvedProducts: Array.isArray(sch.productsToAdd) && sch.productsToAdd.length > 0
          ? sch.productsToAdd
          : (Array.isArray(productActions) && productActions.length > 0
              ? productActions.map(p => ({ name: p.name, status: normalizeRoutineStatusValue(p.repurchaseVerdict || 'to_try') }))
              : extractRoutineProductsFromText(sch.desc || '', sch.title || ''))
      }));
      handleIntegrateInteractiveSchedule(msgId, preparedForInteractive);
    }

    setMessages(prev => (Array.isArray(prev) ? prev : []).map(m => m.id === msgId ? {
      ...m,
      executedActions: {
        ...(m.executedActions || {}),
        productComparison: true,
        products: true,
        schedule: true
      }
    } : m));

    if (showToast) {
      showToast(
        'success',
        comparison.strategy === 'wait_until_finished' ? 'En Espera + Veredicto Guardado' : 'Alternancia + Veredicto Guardado',
        comparison.strategy === 'wait_until_finished'
          ? `Se anotó esperar a terminar el actual y se marcó "${comparison.winnerProduct?.name}" para tu próxima compra.`
          : `Se configuró la alternancia en tu rutina y tu veredicto de recompra.`
      );
    }
  };

  const handleClearChat = () => {
    if (window.confirm("¿Deseas reiniciar la conversación con AURA Copilot?")) {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem('aura-copilot-messages');
      }
      setMessages([]);
      showToast('info', 'Chat Reiniciado', 'Historial de conversación despejado.');
    }
  };

  return (
    <div className="space-y-6 animate-fade-in flex flex-col h-[calc(100vh-140px)] min-h-[600px]">
      {/* Conflict / Duplication Resolution Modal */}
      {conflictModal && (
        <div className="fixed inset-0 bg-[#0b0c10]/85 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-[#171a24] border border-[#e0a96d]/40 p-6 rounded-2xl max-w-2xl w-full space-y-5 shadow-2xl max-h-[85vh] flex flex-col animate-scale-up">
            <div className="flex items-start justify-between border-b border-slate-800 pb-4 shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-100 font-outfit">
                    Similitudes o Duplicados Detectados
                  </h3>
                  <p className="text-xs text-slate-400">
                    Encontramos elementos en <span className="text-[#e0a96d] font-semibold">{conflictModal.title}</span> que ya existen en tu sistema. ¿Cómo te gustaría gestionarlos?
                  </p>
                </div>
              </div>
              <button
                onClick={() => setConflictModal(null)}
                className="text-slate-400 hover:text-slate-200 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4 overflow-y-auto flex-1 pr-1">
              {conflictModal.conflicts.map((conf, idx) => {
                const newName = conf.newItem.title || conf.newItem.name;
                const existName = conf.existingItem.title || conf.existingItem.name;
                const newDetail = conf.newItem.protocol || conf.newItem.notes || (conf.newItem.duration ? `${Math.round(conf.newItem.duration / 60)} min` : conf.newItem.time);
                const existDetail = conf.existingItem.protocol || conf.existingItem.notes || (conf.existingItem.duration ? `${Math.round(conf.existingItem.duration / 60)} min` : conf.existingItem.time);

                return (
                  <div key={conf.id || idx} className="bg-[#0b0c10] border border-slate-800 rounded-xl p-4 space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                      <div className="p-3 rounded-lg bg-[#171a24]/80 border border-slate-700/60 flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 block mb-1">
                            Ya en tu Sistema
                          </span>
                          <p className="font-bold text-xs text-slate-200">{existName}</p>
                        </div>
                        {existDetail && <p className="text-[10px] text-slate-400 mt-2 truncate">{existDetail}</p>}
                      </div>

                      <div className="p-3 rounded-lg bg-[#e0a96d]/10 border border-[#e0a96d]/30 flex flex-col justify-between">
                        <div>
                          <span className="text-[10px] uppercase font-bold tracking-wider text-[#e0a96d] block mb-1">
                            Nuevo de AURA Copilot
                          </span>
                          <p className="font-bold text-xs text-slate-100">{newName}</p>
                        </div>
                        {newDetail && <p className="text-[10px] text-[#f5d4af] mt-2 truncate">{newDetail}</p>}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => {
                          setConflictModal(prev => ({
                            ...prev,
                            conflicts: prev.conflicts.map((c, i) => i === idx ? { ...c, resolution: 'replace' } : c)
                          }));
                        }}
                        className={`text-[11px] font-bold py-1.5 px-3 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                          conf.resolution === 'replace'
                            ? 'bg-[#e0a96d] text-[#0b0c10] shadow-sm font-extrabold'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Reemplazar existente</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setConflictModal(prev => ({
                            ...prev,
                            conflicts: prev.conflicts.map((c, i) => i === idx ? { ...c, resolution: 'keep_both' } : c)
                          }));
                        }}
                        className={`text-[11px] font-bold py-1.5 px-3 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                          conf.resolution === 'keep_both'
                            ? 'bg-sky-500 text-slate-900 shadow-sm font-extrabold'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <Plus className="w-3 h-3" />
                        <span>Conservar ambos</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setConflictModal(prev => ({
                            ...prev,
                            conflicts: prev.conflicts.map((c, i) => i === idx ? { ...c, resolution: 'skip' } : c)
                          }));
                        }}
                        className={`text-[11px] font-bold py-1.5 px-3 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer ${
                          conf.resolution === 'skip'
                            ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        <X className="w-3 h-3" />
                        <span>Omitir</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-between items-center pt-4 border-t border-slate-800 shrink-0">
              <button
                type="button"
                onClick={() => setConflictModal(null)}
                className="border border-slate-700 hover:bg-slate-800 text-slate-300 text-xs font-bold py-2 px-4 rounded-lg cursor-pointer transition-all"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleConfirmConflictResolution}
                className="btn-rose-gold text-xs font-bold py-2.5 px-6 rounded-lg cursor-pointer transition-all shadow-md flex items-center gap-2"
              >
                <Check className="w-4 h-4" />
                <span>Confirmar y Aplicar</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Header Bar */}
      <div className="glass-panel p-4 sm:p-5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#e0a96d] to-[#b37d46] flex items-center justify-center text-[#0b0c10] font-black shadow-lg shadow-[#e0a96d]/20 shrink-0">
            <Sparkles className="w-5 h-5 animate-pulse" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base sm:text-lg font-black text-slate-100 font-outfit">
                AURA Copilot & Conversor de Rutinas IA
              </h2>
              {geminiApiKey && geminiApiKey.trim() ? (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  IA Gemini Activa
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => setActiveModule && setActiveModule('sync')}
                  className="text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/40 flex items-center gap-1 cursor-pointer transition-colors"
                  title="Configura tu clave de Gemini en Sync para habilitar respuestas inteligentes completas"
                >
                  <AlertTriangle className="w-3 h-3" />
                  Sin API Key (Configurar)
                </button>
              )}
            </div>
            <p className="text-xs text-slate-400">
              Pregúntame cualquier duda de nutrición, café, estilo de vida, outfits, skincare o pega una rutina para integrarla a tus módulos.
            </p>
          </div>
        </div>

        <button
          onClick={handleClearChat}
          className="text-xs text-slate-400 hover:text-rose-300 flex items-center gap-1.5 cursor-pointer bg-[#0b0c10] border border-slate-800 hover:border-rose-500/30 px-3 py-1.5 rounded-lg transition-colors self-start sm:self-auto"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Limpiar Chat</span>
        </button>
      </div>

      {/* Quick New Product Routine Integrator Bar */}
      <div className="bg-[#171a24] border border-[#e0a96d]/25 p-3.5 rounded-2xl flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <span className="text-base bg-[#e0a96d]/15 border border-[#e0a96d]/30 w-8 h-8 rounded-lg flex items-center justify-center shrink-0">
            🧴
          </span>
          <div>
            <h3 className="text-xs font-bold text-slate-100">
              Integrar o Comparar Producto en mi Rutina Diaria
            </h3>
            <p className="text-[11px] text-slate-400">
              Sube foto o escribe el producto: te diré en qué paso va, si esperar a terminar el actual o alternar (ej. shampoos), y cuál volver a comprar.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 w-full lg:w-auto">
          <input
            ref={productPhotoInputRef}
            type="file"
            accept="image/*"
            onChange={handleProductPhotoUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => productPhotoInputRef.current?.click()}
            className="bg-[#0b0c10] hover:bg-slate-800 border border-[#e0a96d]/40 text-[#e0a96d] text-[11px] font-bold py-1.5 px-3 rounded-xl flex items-center gap-1.5 cursor-pointer transition-all shrink-0"
            title="Subir foto de un producto para integrarlo o compararlo con lo que ya tienes"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>📷 Subir Foto</span>
          </button>
          <input
            type="text"
            value={newProductQuickInput}
            onChange={(e) => setNewProductQuickInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newProductQuickInput.trim()) {
                e.preventDefault();
                const prefixMap = {
                  owned: 'Compré o ya tengo este producto',
                  to_buy: 'Quiero agregar como por comprar este producto',
                  to_try: 'Quiero agregar como por probar este producto',
                  never: 'Quiero registrar como no usar este producto'
                };
                const prefix = prefixMap[newProductOwnedState] || prefixMap.to_try;
                handleSendMessage(`${prefix}: "${newProductQuickInput.trim()}". ¿Cómo, a qué hora y en qué paso de mi rutina diaria me recomiendas agregarlo? Si ya tengo otro con la misma función, dime si debo esperar a terminar el actual o si conviene alternarlos, y cuál es mejor para conservar y volver a comprar la próxima vez.`);
                setNewProductQuickInput('');
              }
            }}
            placeholder="Ej. Protector solar para cabello, Nivea, Shampoo..."
            className="flex-1 lg:w-60 bg-[#0b0c10] border border-[#e0a96d]/25 rounded-xl py-1.5 px-3 text-xs text-slate-100 focus:outline-none focus:border-[#e0a96d]"
          />
          <select
            value={newProductOwnedState}
            onChange={(e) => setNewProductOwnedState(e.target.value)}
            className="bg-[#0b0c10] border border-[#e0a96d]/25 rounded-xl py-1.5 px-2.5 text-[11px] text-slate-200 cursor-pointer"
          >
            <option value="owned">✅ Ya lo tengo</option>
            <option value="to_buy">🛒 Por comprar</option>
            <option value="to_try">🧪 Por probar</option>
            <option value="never">🚫 No usar</option>
          </select>
          <button
            type="button"
            disabled={!newProductQuickInput.trim() || isProcessing}
            onClick={() => {
              if (!newProductQuickInput.trim()) return;
              const prefixMap = {
                owned: 'Compré o ya tengo este producto',
                to_buy: 'Quiero agregar como por comprar este producto',
                to_try: 'Quiero agregar como por probar este producto',
                never: 'Quiero registrar como no usar este producto'
              };
              const prefix = prefixMap[newProductOwnedState] || prefixMap.to_try;
              handleSendMessage(`${prefix}: "${newProductQuickInput.trim()}". ¿Cómo, a qué hora y en qué paso de mi rutina diaria me recomiendas agregarlo? Si ya tengo otro con la misma función, dime si debo esperar a terminar el actual o si conviene alternarlos, y cuál es mejor para conservar y volver a comprar la próxima vez.`);
              setNewProductQuickInput('');
            }}
            className="btn-rose-gold text-[11px] font-bold py-1.5 px-3.5 rounded-xl flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Evaluar en mi Rutina</span>
          </button>
        </div>
      </div>

      {/* Quick Prompts Chips */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 shrink-0 scrollbar-none">
        <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 shrink-0">
          <Zap className="w-3.5 h-3.5 text-[#e0a96d]" />
          <span>Sugerencias:</span>
        </span>
        {quickPrompts.map((qp, idx) => (
          <button
            key={idx}
            onClick={() => handleSendMessage(qp.text)}
            className="text-[11px] font-semibold text-slate-300 hover:text-[#e0a96d] bg-[#171a24] hover:bg-slate-800 border border-[#e0a96d]/20 hover:border-[#e0a96d]/40 px-3 py-1.5 rounded-full shrink-0 cursor-pointer transition-all flex items-center gap-1.5"
          >
            <span>{qp.label}</span>
          </button>
        ))}
      </div>

      {/* Messages Scroll Area */}
      <div className="glass-panel p-4 sm:p-6 rounded-2xl flex-1 overflow-y-auto space-y-4">
        {messages.length === 0 ? (
          <div className="text-center py-16 text-slate-500 space-y-3">
            <Bot className="w-12 h-12 text-slate-600 mx-auto" />
            <p className="text-sm">¿En qué rutina o plan de estilo de vida te gustaría trabajar hoy?</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isBot = msg.sender === 'copilot';
            const hasProductComparison = Boolean(msg.actions?.productComparison);
            const hasProducts = msg.actions?.products?.length > 0;
            const hasSelfCare = msg.actions?.selfCare?.length > 0;
            const hasTimers = msg.actions?.timers?.length > 0;
            const hasSchedule = msg.actions?.schedule?.length > 0;

            return (
              <div
                key={msg.id}
                className={`flex gap-3 max-w-3xl ${isBot ? 'mr-auto' : 'ml-auto flex-row-reverse'}`}
              >
                {/* Avatar */}
                <div
                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                    isBot
                      ? 'bg-gradient-to-br from-[#e0a96d] to-[#b37d46] text-[#0b0c10]'
                      : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  {isBot ? <Sparkles className="w-4 h-4" /> : <User className="w-4 h-4" />}
                </div>

                {/* Message Bubble */}
                <div
                  className={`rounded-2xl p-4 sm:p-5 space-y-3 text-xs leading-relaxed ${
                    isBot
                      ? 'bg-[#171a24] border border-[#e0a96d]/20 text-slate-200 shadow-xl'
                      : 'bg-[#e0a96d]/15 border border-[#e0a96d]/40 text-slate-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4 border-b border-slate-800/60 pb-2 text-[10px] text-slate-400">
                    <div className="flex items-center gap-2">
                      <span className="font-bold">{isBot ? 'AURA Copilot' : 'Tú'}</span>
                      {isBot && msg.meta && (
                        msg.meta.usedFallback ? (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 font-semibold text-[9px]">
                            ⚡ Modo local
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold text-[9px]">
                            🤖 Gemini IA
                          </span>
                        )
                      )}
                    </div>
                    <span>{msg.timestamp}</span>
                  </div>

                  {/* Image Preview if User uploaded a product photo */}
                  {msg.imagePreview && (
                    <div className="pt-1">
                      <img
                        src={msg.imagePreview}
                        alt="Producto subido"
                        className="w-28 h-28 object-cover rounded-xl border border-[#e0a96d]/40 shadow-md"
                      />
                    </div>
                  )}

                  {/* Markdown / Body Text */}
                  <div className="whitespace-pre-wrap leading-relaxed space-y-2 font-normal text-slate-200">
                    {msg.text}
                  </div>

                  {/* Action Cards (If extracted by AI) */}
                  {isBot && (hasProductComparison || hasProducts || hasSelfCare || hasTimers || hasSchedule) && (
                    <div className="pt-3 border-t border-slate-800 space-y-3">
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#e0a96d]">
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>Acciones Inteligentes Listas para Agregar a tus Módulos:</span>
                      </div>

                      {/* 0. Product Overlap Strategy (Wait until finished vs Alternate) & Winner Verdict */}
                      {hasProductComparison && (() => {
                        const pc = msg.actions.productComparison;
                        const isWait = pc.strategy === 'wait_until_finished';
                        return (
                          <div className={`bg-[#0b0c10] border p-4 rounded-xl space-y-3 ${
                            isWait ? 'border-amber-500/40' : 'border-sky-500/40'
                          }`}>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-full border ${
                                  isWait
                                    ? 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                                    : 'bg-sky-500/15 text-sky-300 border-sky-500/40'
                                }`}>
                                  {pc.strategyBadge || (isWait ? '⏳ Esperar a que se termine el actual' : '🔄 Sí conviene alternar')}
                                </span>
                                {pc.categoryLabel && (
                                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                                    {pc.categoryLabel}
                                  </span>
                                )}
                              </div>

                              <button
                                type="button"
                                disabled={msg.executedActions?.productComparison}
                                onClick={() => handleApplyProductComparison(msg.id, pc, msg.actions.schedule, msg.actions.products)}
                                className={`text-[11px] font-bold py-1.5 px-3.5 rounded-lg flex items-center gap-1.5 cursor-pointer transition-all ${
                                  msg.executedActions?.productComparison
                                    ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                                    : 'btn-rose-gold shadow-sm'
                                }`}
                              >
                                {msg.executedActions?.productComparison ? (
                                  <>
                                    <Check className="w-3.5 h-3.5" />
                                    <span>Estrategia y Veredicto Guardados</span>
                                  </>
                                ) : (
                                  <>
                                    <Sparkles className="w-3.5 h-3.5" />
                                    <span>
                                      {isWait
                                        ? '⏳ Poner en espera + Guardar cuál recomprar'
                                        : '🔄 Alternar en mi Rutina + Guardar veredicto'}
                                    </span>
                                  </>
                                )}
                              </button>
                            </div>

                            {pc.whyStrategy && (
                              <p className="text-[11px] text-slate-300 leading-relaxed bg-[#171a24]/90 p-2.5 rounded-lg border border-slate-800">
                                {pc.whyStrategy}
                              </p>
                            )}

                            {/* Winner vs Loser for Next Repurchase */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {pc.winnerProduct && (
                                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 space-y-1">
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                                      🏆 Conservar y comprar la próxima vez
                                    </span>
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold">
                                      ✅ Recomprar
                                    </span>
                                  </div>
                                  <p className="text-xs font-bold text-slate-100">{pc.winnerProduct.name}</p>
                                  {pc.winnerProduct.reason && (
                                    <p className="text-[10px] text-slate-300 leading-snug">{pc.winnerProduct.reason}</p>
                                  )}
                                </div>
                              )}

                              {pc.loserProduct && (
                                <div className={`p-3 rounded-xl border space-y-1 ${
                                  isWait
                                    ? 'bg-rose-500/10 border-rose-500/30'
                                    : 'bg-sky-500/10 border-sky-500/30'
                                }`}>
                                  <div className="flex items-center justify-between gap-1">
                                    <span className={`text-[10px] font-extrabold uppercase tracking-wider ${
                                      isWait ? 'text-amber-300' : 'text-sky-300'
                                    }`}>
                                      {isWait ? '⏳ Terminar envase actual / En espera' : '🔄 Producto en Alternancia'}
                                    </span>
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                      pc.loserProduct.verdict === 'no'
                                        ? 'bg-rose-500/20 text-rose-300'
                                        : 'bg-sky-500/20 text-sky-300'
                                    }`}>
                                      {pc.loserProduct.verdict === 'no' ? '🚫 No volver a comprar' : '🔄 Alternar'}
                                    </span>
                                  </div>
                                  <p className="text-xs font-bold text-slate-100">{pc.loserProduct.name}</p>
                                  {pc.loserProduct.reason && (
                                    <p className="text-[10px] text-slate-300 leading-snug">{pc.loserProduct.reason}</p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })()}

                      {/* 1. Products to Price Comparator */}
                      {hasProducts && (
                        <div className="bg-[#0b0c10] border border-amber-500/20 p-3.5 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-amber-400 text-xs flex items-center gap-1.5">
                              <ShoppingBag className="w-4 h-4" />
                              Compras Necesarias ({msg.actions.products.length} Insumos)
                            </span>
                            <button
                              disabled={msg.executedActions?.products}
                              onClick={() => handleAddProductsToComparator(msg.id, msg.actions.products)}
                              className={`text-[11px] font-bold py-1 px-3 rounded-lg flex items-center gap-1 cursor-pointer transition-all ${
                                msg.executedActions?.products
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                  : 'btn-rose-gold shadow-sm'
                              }`}
                            >
                              {msg.executedActions?.products ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Agregados a Compras</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Agregar al Comparador</span>
                                </>
                              )}
                            </button>
                          </div>
                          <ul className="space-y-1 text-slate-300">
                            {msg.actions.products.map((p, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-[11px]">
                                <span className="text-[#e0a96d] font-bold">•</span>
                                <div>
                                  <strong className="text-slate-100">{p.name}</strong>{' '}
                                  <span className="text-slate-400">({p.category})</span>
                                  {p.notes && <p className="text-[10px] text-slate-500">{p.notes}</p>}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* 2. Self Care Activities to Calendar */}
                      {hasSelfCare && (
                        <div className="bg-[#0b0c10] border border-purple-500/20 p-3.5 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-purple-400 text-xs flex items-center gap-1.5">
                              <Calendar className="w-4 h-4" />
                              Autocuidado Periódico ({msg.actions.selfCare.length} Actividades)
                            </span>
                            <button
                              disabled={msg.executedActions?.selfCare}
                              onClick={() => handleAddSelfCareToCalendar(msg.id, msg.actions.selfCare)}
                              className={`text-[11px] font-bold py-1 px-3 rounded-lg flex items-center gap-1 cursor-pointer transition-all ${
                                msg.executedActions?.selfCare
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                  : 'btn-rose-gold shadow-sm'
                              }`}
                            >
                              {msg.executedActions?.selfCare ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Agregadas a Calendario</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Agregar a Autocuidado</span>
                                </>
                              )}
                            </button>
                          </div>
                          <ul className="space-y-1.5 text-slate-300">
                            {msg.actions.selfCare.map((sc, idx) => (
                              <li key={idx} className="flex items-start gap-2 text-[11px]">
                                <span className="text-purple-400 font-bold">•</span>
                                <div>
                                  <strong className="text-slate-100">{sc.title}</strong>{' '}
                                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-500/15 text-purple-300 border border-purple-500/30 font-bold">
                                    {sc.protocol || `Cada ${sc.daysInterval || 2} días`}
                                  </span>
                                  {sc.notes && <p className="text-[10px] text-slate-500">{sc.notes}</p>}
                                </div>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* 3. Timers */}
                      {hasTimers && (
                        <div className="bg-[#0b0c10] border border-sky-500/20 p-3.5 rounded-xl space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-sky-400 text-xs flex items-center gap-1.5">
                              <Clock className="w-4 h-4" />
                              Temporizadores Listos ({msg.actions.timers.length})
                            </span>
                            <button
                              disabled={msg.executedActions?.timers}
                              onClick={() => handleAddTimers(msg.id, msg.actions.timers)}
                              className={`text-[11px] font-bold py-1 px-3 rounded-lg flex items-center gap-1 cursor-pointer transition-all ${
                                msg.executedActions?.timers
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30'
                                  : 'btn-rose-gold shadow-sm'
                              }`}
                            >
                              {msg.executedActions?.timers ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Creados en Temporizadores</span>
                                </>
                              ) : (
                                <>
                                  <Plus className="w-3 h-3" />
                                  <span>Crear Temporizadores</span>
                                </>
                              )}
                            </button>
                          </div>
                          <div className="flex flex-wrap gap-2 pt-1">
                            {msg.actions.timers.map((t, idx) => (
                              <div key={idx} className="bg-[#171a24] border border-sky-500/30 px-2.5 py-1 rounded-lg text-[11px] flex items-center gap-2">
                                <span className="font-bold text-slate-200">{t.name}</span>
                                <span className="text-[10px] font-mono text-sky-400 font-bold">
                                  {Math.round(t.durationSeconds / 60)} min
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* 4. Interactive Schedule & Product Status Integrator (shown for schedule blocks OR routine-category products) */}
                      {(() => {
                        const rawScheduleArr = Array.isArray(msg.actions?.schedule) ? msg.actions.schedule : [];
                        const rawProductsArr = Array.isArray(msg.actions?.products) ? msg.actions.products : [];
                        const routineProductCategories = new Set(['skincare', 'cabello', 'higiene', 'dental', 'suplementos']);
                        const routineOnlyProducts = rawProductsArr.filter(p =>
                          p && p.name && routineProductCategories.has(String(p.category || '').toLowerCase().trim())
                        );
                        const baseScheduleList = rawScheduleArr.length > 0
                          ? rawScheduleArr
                          : (routineOnlyProducts.length > 0 && msg.id !== 'msg-welcome'
                              ? [{
                                  time: '06:30 AM',
                                  title: 'Rutina Diaria',
                                  desc: `Integrar ${routineOnlyProducts.map(p => p.name).filter(Boolean).join(', ')} en tu rutina.`,
                                  productsToAdd: routineOnlyProducts.map(p => ({
                                    name: p.name,
                                    status: normalizeRoutineStatusValue(p.repurchaseVerdict || 'to_try')
                                  }))
                                }]
                              : []);

                        if (baseScheduleList.length === 0) return null;

                        const safeSched = sanitizeScheduleList(schedule);
                        const effectiveScheduleList = baseScheduleList.map((sch) => {
                          let resolvedProds = Array.isArray(sch.productsToAdd) && sch.productsToAdd.length > 0
                            ? sch.productsToAdd.filter(p => p && p.name).map(p => ({
                                name: String(p.name).trim(),
                                status: normalizeRoutineStatusValue(p.status)
                              }))
                            : [];
                          if (resolvedProds.length === 0 && rawProductsArr.length > 0) {
                            resolvedProds = rawProductsArr.filter(p => p && p.name).map(p => ({
                              name: String(p.name).trim(),
                              status: normalizeRoutineStatusValue(p.repurchaseVerdict || 'to_try')
                            }));
                          }
                          if (resolvedProds.length === 0) {
                            resolvedProds = extractRoutineProductsFromText(sch.desc || '', sch.title || '').map(p => ({
                              name: p.name,
                              status: normalizeRoutineStatusValue(p.status)
                            }));
                          }
                          return { ...sch, resolvedProducts: resolvedProds };
                        });

                        const statusChoices = [
                          { val: 'owned', icon: '✅', label: 'Lo tengo', activeCls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/60' },
                          { val: 'to_buy', icon: '🛒', label: 'Por comprar', activeCls: 'bg-amber-500/25 text-amber-200 border-amber-400/60' },
                          { val: 'to_try', icon: '🧪', label: 'Por probar', activeCls: 'bg-violet-500/25 text-violet-200 border-violet-400/60' },
                          { val: 'never', icon: '🚫', label: 'No usar', activeCls: 'bg-rose-500/25 text-rose-200 border-rose-400/60' }
                        ];

                        return (
                          <div className="bg-[#0b0c10] border border-emerald-500/25 p-3.5 rounded-xl space-y-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-bold text-emerald-400 text-xs flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>Integrar a tu Rutina Diaria y Catálogo ({effectiveScheduleList.length})</span>
                              </span>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleIntegrateInteractiveSchedule(msg.id, effectiveScheduleList)}
                                  className={`text-[11px] font-bold py-1.5 px-3 rounded-lg flex items-center gap-1 cursor-pointer transition-all ${
                                    msg.executedActions?.schedule
                                      ? 'bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/40'
                                      : 'btn-rose-gold shadow-sm'
                                  }`}
                                >
                                  {msg.executedActions?.schedule ? (
                                    <>
                                      <Check className="w-3 h-3" />
                                      <span>Integrado (Actualizar)</span>
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-3 h-3" />
                                      <span>Integrar a mi Rutina y Catálogo</span>
                                    </>
                                  )}
                                </button>
                                {msg.executedActions?.schedule && setActiveModule && (
                                  <button
                                    type="button"
                                    onClick={() => setActiveModule('schedule')}
                                    className="text-[11px] font-bold py-1.5 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 flex items-center gap-1 cursor-pointer transition-all"
                                  >
                                    <span>Ver Rutina</span>
                                    <ChevronRight className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="space-y-2.5">
                              {effectiveScheduleList.map((sch, schIdx) => {
                                const cardKey = `${msg.id}-${schIdx}`;
                                const draft = scheduleActionDrafts[cardKey] || {};
                                const autoBlock = findBestMatchingScheduleBlock(sch, sch.resolvedProducts.map(p => p.name));
                                const targetBlockId = draft.targetBlockId !== undefined
                                  ? draft.targetBlockId
                                  : (autoBlock ? String(autoBlock.id) : '__new__');
                                const selectedBlock = targetBlockId !== '__new__'
                                  ? safeSched.find(s => String(s.id) === String(targetBlockId))
                                  : null;
                                const blockSteps = selectedBlock ? parseNumberedSteps(selectedBlock.desc || '') : [];
                                const autoStep = selectedBlock
                                  ? findBestStepInBlock(selectedBlock, sch.resolvedProducts.map(p => p.name), sch.desc || '')
                                  : null;
                                const selectedStepVal = draft.stepIndex !== undefined
                                  ? (draft.stepIndex === null ? '' : String(draft.stepIndex))
                                  : (autoStep !== null ? String(autoStep) : '');

                                const newBlockCat = inferScheduleCategoryFromTime(sch.time || '08:00 AM', sch.category);
                                const catLabelMap = { morning: '🌅 Mañana', afternoon: '☀️ Tarde', night: '🌙 Noche' };

                                return (
                                  <div key={schIdx} className="bg-[#171a24] border border-slate-800 rounded-xl p-3 space-y-2.5">
                                    {targetBlockId === '__new__' && (
                                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 font-bold">
                                          ✨ Nuevo bloque • {sch.time || '08:00 AM'} ({catLabelMap[newBlockCat] || '🌅 Mañana'})
                                        </span>
                                        <span className="text-slate-300 font-semibold truncate">{sch.title}</span>
                                      </div>
                                    )}
                                    {/* Target Routine Block + Optional Step Picker */}
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                                      <div className={blockSteps.length >= 2 ? 'sm:col-span-7' : 'sm:col-span-12'}>
                                        <label className="text-[9px] uppercase font-bold tracking-wider text-slate-400 block mb-1">
                                          🎯 Bloque en tu Rutina Diaria:
                                        </label>
                                        <select
                                          value={targetBlockId}
                                          onChange={(e) => {
                                            const nextId = e.target.value;
                                            const nextBlk = nextId !== '__new__'
                                              ? safeSched.find(s => String(s.id) === String(nextId))
                                              : null;
                                            const nextAutoStep = nextBlk
                                              ? findBestStepInBlock(nextBlk, sch.resolvedProducts.map(p => p.name), sch.desc || '')
                                              : null;
                                            setScheduleActionDrafts(prev => ({
                                              ...prev,
                                              [cardKey]: {
                                                ...prev[cardKey],
                                                targetBlockId: nextId,
                                                stepIndex: nextAutoStep
                                              }
                                            }));
                                          }}
                                          className="w-full bg-[#0b0c10] border border-[#e0a96d]/30 rounded-lg py-1.5 px-2 text-[11px] text-slate-100 font-semibold focus:outline-none focus:border-[#e0a96d] cursor-pointer"
                                        >
                                          {safeSched.map(s => (
                                            <option key={s.id} value={String(s.id)}>
                                              {s.time} — {s.title}
                                            </option>
                                          ))}
                                          <option value="__new__">
                                            ✨ Crear bloque nuevo ({sch.time || '08:00 AM'} — {sch.title})
                                          </option>
                                        </select>
                                      </div>

                                      {blockSteps.length >= 2 && (
                                        <div className="sm:col-span-5">
                                          <label className="text-[9px] uppercase font-bold tracking-wider text-slate-400 block mb-1">
                                            ↳ Paso específico:
                                          </label>
                                          <select
                                            value={selectedStepVal}
                                            onChange={(e) => {
                                              const val = e.target.value === '' ? null : Number(e.target.value);
                                              setScheduleActionDrafts(prev => ({
                                                ...prev,
                                                [cardKey]: {
                                                  ...prev[cardKey],
                                                  targetBlockId,
                                                  stepIndex: val
                                                }
                                              }));
                                            }}
                                            className="w-full bg-[#0b0c10] border border-emerald-500/35 rounded-lg py-1.5 px-2 text-[11px] text-emerald-200 font-semibold focus:outline-none focus:border-emerald-400 cursor-pointer"
                                          >
                                            {blockSteps.map(st => (
                                              <option key={st.index} value={String(st.index)}>
                                                Paso {st.stepNumber}: {st.text.slice(0, 32)}{st.text.length > 32 ? '…' : ''}
                                              </option>
                                            ))}
                                            <option value="">General (al final del bloque)</option>
                                          </select>
                                        </div>
                                      )}
                                    </div>

                                    {/* Interactive Product Status Selector (4 options per product) */}
                                    {sch.resolvedProducts.length > 0 && (
                                      <div className="space-y-1.5">
                                        <span className="text-[9px] uppercase font-bold tracking-wider text-slate-400 block">
                                          🧴 Elige el estado con el que se guardará en tu Rutina y Catálogo:
                                        </span>
                                        {sch.resolvedProducts.map((pt, pIdx) => {
                                          const pKey = normalizeCopilotText(pt.name) || `p-${pIdx}`;
                                          const currentSt = draft.productStatuses?.[pKey] || normalizeRoutineStatusValue(pt.status);
                                          return (
                                            <div
                                              key={pIdx}
                                              className="bg-[#0b0c10] border border-slate-800 rounded-lg p-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                            >
                                              <span className="text-[11px] font-bold text-slate-100">
                                                {pt.name}
                                              </span>
                                              <div className="flex flex-wrap items-center gap-1">
                                                {statusChoices.map(opt => {
                                                  const isActive = currentSt === opt.val;
                                                  return (
                                                    <button
                                                      key={opt.val}
                                                      type="button"
                                                      onClick={() => {
                                                        setScheduleActionDrafts(prev => ({
                                                          ...prev,
                                                          [cardKey]: {
                                                            ...prev[cardKey],
                                                            productStatuses: {
                                                              ...(prev[cardKey]?.productStatuses || {}),
                                                              [pKey]: opt.val
                                                            }
                                                          }
                                                        }));
                                                      }}
                                                      className={`px-2 py-0.5 rounded-md border text-[10px] font-bold transition-all cursor-pointer ${
                                                        isActive
                                                          ? opt.activeCls
                                                          : 'bg-[#171a24] border-slate-700/80 text-slate-400 hover:text-slate-200'
                                                      }`}
                                                    >
                                                      {opt.icon} {opt.label}
                                                    </button>
                                                  );
                                                })}
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    )}

                                    {sch.desc && (
                                      <p className="text-[10px] text-slate-400 leading-relaxed">
                                        💡 {sch.desc}
                                      </p>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })()}

                      {/* Pet Guide Actions (Mona & Displasia) */}
                      {Array.isArray(msg.actions.petGuide) && msg.actions.petGuide.length > 0 && (
                        <div className="p-3.5 rounded-2xl bg-[#11131a] border border-[#e0a96d]/25 space-y-2.5">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <span className="font-bold text-slate-200 flex items-center gap-1.5 text-xs">
                              <span className="text-base">🐕</span> Guía de Mona & Displasia ({msg.actions.petGuide.length} Recomendaciones)
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleAddPetGuide(msg.id, msg.actions.petGuide)}
                                disabled={msg.executedActions?.petGuide}
                                className={`px-3 py-1 rounded-xl font-bold flex items-center gap-1.5 transition-all text-xs cursor-pointer ${
                                  msg.executedActions?.petGuide
                                    ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 cursor-default'
                                    : 'bg-[#e0a96d] text-[#0b0c10] hover:bg-[#b37d46]'
                                }`}
                              >
                                {msg.executedActions?.petGuide ? (
                                  <>
                                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                                    <span>Agregado a la Guía ✓</span>
                                  </>
                                ) : (
                                  <>
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>🐕 Agregar a Guía de Mona</span>
                                  </>
                                )}
                              </button>

                              {msg.executedActions?.petGuide && setActiveModule && (
                                <button
                                  onClick={() => setActiveModule('pet')}
                                  className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold flex items-center gap-1 transition-all cursor-pointer"
                                  title="Ver en sección de Mascota & Cuidados"
                                >
                                  <span>Ver Guía</span>
                                  <ChevronRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            {msg.actions.petGuide.map((g, idx) => (
                              <div key={idx} className="p-2.5 rounded-xl bg-[#171a24] border border-slate-800 text-[11px] space-y-1">
                                <div className="flex items-center gap-1.5 font-bold text-slate-200">
                                  <span>{g.icon || '🐾'}</span>
                                  <span>{g.title}</span>
                                  <span className="text-[9px] font-mono px-1.5 py-0.2 rounded bg-slate-800 text-[#e0a96d] uppercase">
                                    {g.category || 'care'}
                                  </span>
                                </div>
                                <p className="text-slate-400 text-[10px] leading-relaxed line-clamp-2">
                                  {g.content}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isProcessing && (
          <div className="flex gap-3 max-w-xl mr-auto">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#e0a96d] to-[#b37d46] text-[#0b0c10] flex items-center justify-center shrink-0">
              <Loader2 className="w-4 h-4 animate-spin" />
            </div>
            <div className="bg-[#171a24] border border-[#e0a96d]/20 rounded-2xl p-4 text-xs text-slate-300 space-y-1">
              <p className="font-bold text-[#e0a96d] flex items-center gap-2">
                <span>Estructurando estrategia y desglosando acciones...</span>
              </p>
              <p className="text-[10px] text-slate-400">
                Analizando frecuencias, compras necesarias, temporizadores y compatibilidad de hábitos.
              </p>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSendMessage();
        }}
        className="glass-panel p-3 rounded-2xl flex items-end gap-3 shrink-0"
      >
        <button
          type="button"
          disabled={isProcessing}
          onClick={() => productPhotoInputRef.current?.click()}
          className="bg-[#0b0c10] hover:bg-slate-800 border border-[#e0a96d]/30 text-[#e0a96d] text-xs font-bold py-3 px-3.5 rounded-xl cursor-pointer transition-all flex items-center gap-1.5 shrink-0 disabled:opacity-50"
          title="Subir foto de un producto para que Copilot te diga cómo agregarlo, si esperar o alternar, y cuál volver a comprar"
        >
          <Camera className="w-4 h-4" />
          <span className="hidden md:inline text-[11px]">Foto Producto</span>
        </button>
        <textarea
          rows="2"
          placeholder="Escribe o sube un producto (ej. 'Tengo Terssura crema corporal y Nivea crema corporal' o 'Compré otro shampoo')..."
          value={inputPrompt}
          onChange={(e) => setInputPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSendMessage();
            }
          }}
          className="flex-1 bg-[#0b0c10] border border-[#e0a96d]/20 rounded-xl py-2.5 px-3.5 text-slate-100 text-xs focus:outline-none focus:border-[#e0a96d] resize-none leading-relaxed"
        />
        <button
          type="submit"
          disabled={!inputPrompt.trim() || isProcessing}
          className="btn-rose-gold text-xs font-bold py-3 px-5 rounded-xl cursor-pointer transition-all shadow-md flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed shrink-0"
        >
          {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          <span className="hidden sm:inline">Enviar</span>
        </button>
      </form>
    </div>
  );
}
