import React, { useState, useEffect, useRef } from 'react';
import {
  Calendar,
  Tag,
  MapPin,
  Shirt,
  BookOpen,
  Clock,
  Menu,
  X,
  Droplet,
  CloudSun,
  Home,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  Award,
  Cloud,
  HeartPulse,
  Activity,
  Bot,
  Sparkles,
  MessageSquare,
  Utensils,
  Flame,
  Scale,
  Droplets,
  PawPrint,
  ShoppingBag,
  RotateCcw
} from 'lucide-react';

// Firebase Client SDK
import { initializeApp, getApps, getApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';

// Import modules
import ScheduleModule from './components/ScheduleModule';
import PetCareModule from './components/PetCareModule';
import NutritionModule from './components/NutritionModule';
import AromatherapyModule from './components/AromatherapyModule';
import PriceComparatorModule from './components/PriceComparatorModule';
import ExperiencesModule from './components/ExperiencesModule';
import WardrobeModule from './components/WardrobeModule';
import ManualsModule from './components/ManualsModule';
import TimersModule from './components/TimersModule';
import HealthTrackerModule from './components/HealthTrackerModule';
import CopilotModule from './components/CopilotModule';
import SyncModule from './components/SyncModule';
import BagEssentialsChecklist from './components/BagEssentialsChecklist';
import Toast from './components/Toast';
import ErrorBoundary from './components/ErrorBoundary';
import { 
  safeNumber,
  sanitizeHouseholdList, 
  sanitizeSelfCareList,
  sanitizeScheduleList,
  sanitizeHealthSymptomList,
  sanitizeExperienceList,
  sanitizeWardrobeList,
  sanitizeCustomOutfitList,
  sanitizeManualList,
  sanitizeTimerList,
  sanitizeNutritionList,
  sanitizeNutritionProfile,
  sanitizeDailyNutritionLogList,
  sanitizeAromatherapyInventory,
  sanitizeAromatherapyBlendList,
  sanitizePetData,
  defaultBagEssentials,
  sanitizeBagEssentialsList
} from './utils/sanitizers';

// ==========================================
// DEFAULT / MOCK DATASETS
// ==========================================

const initialSchedule = [
  { id: 1, time: '06:00 AM', title: 'Estiramientos en cama', desc: 'Abrazo de rodillas (30s), Giro espinal supino (30s/lado), Gato-vaca.', category: 'morning', completed: false },
  { id: 'morning-weigh-in', time: '06:10 AM', title: 'Pesaje en ayunas', desc: 'Pesarse en ayunas al levantarse (antes de higiene oral e hidratación) para registrar el peso objetivo real.', category: 'morning', completed: false },
  { id: 2, time: '06:15 AM', title: 'Higiene oral preventiva', desc: 'Cepillo suave a 45°, raspador lingual de cobre/acero, hilo dental.', category: 'morning', completed: false },
  { id: 3, time: '06:20 AM', title: 'Hidratación primaria', desc: 'Tomar agua tibia sola o con limón después de la higiene oral matutina.', category: 'morning', completed: false },
  { id: 4, time: '07:00 AM', title: 'Entrenamiento matutino', desc: 'Lagartijas / push-ups para elevación de busto y fuerza postural.', category: 'morning', completed: false },
  { id: 5, time: '07:45 AM', title: 'Ducha metodológica', desc: 'Shampoo de chile/romero, acondicionador de medios a puntas (5 min), jabón de arroz, limpiador facial CeraVe, enjuague frío.', category: 'morning', completed: false },
  { id: 6, time: '08:15 AM', title: 'Secado y cuidado corporal', desc: 'Turbante de microfibra, crema de urea en codos/talones, crema hidratante con FPS 30+.', category: 'morning', completed: false },
  { id: 7, time: '08:45 AM', title: 'Desayuno denso + Suplementación', desc: 'Multivitamínico, Omega-3, Calcio + D3, Biotina, Colágeno disuelto.', category: 'morning', completed: false },
  { id: 'oral-post-breakfast', time: '09:15 AM', title: 'Limpieza oral después del desayuno', desc: 'Enjuague con agua tras el desayuno (esperar 20-30 min para proteger el esmalte), cepillo suave a 45° con pasta dental preventiva e hilo dental.', category: 'morning', completed: false },
  { id: 8, time: '12:00 PM', title: 'Reaplicación de FPS (Mediodía)', desc: 'Matificar con papel de arroz y aplicar bruma de rosas + protector FPS.', category: 'afternoon', completed: false },
  { id: 'oral-afternoon', time: '03:00 PM', title: 'Limpieza oral después de la comida', desc: 'Enjuague con agua tras la comida (esperar 20-30 min para proteger el esmalte), cepillo suave a 45° con pasta dental preventiva e hilo dental.', category: 'afternoon', completed: false },
  { id: 9, time: '04:00 PM', title: 'Reaplicación de FPS (Tarde)', desc: 'Brindarle frescura al rostro con bruma de rosas y protector FPS.', category: 'afternoon', completed: false },
  { id: 10, time: '05:00 PM', title: 'Hora del Té', desc: 'Té verde o negro acompañado de sándwiches de pepino y requesón en triángulos sin corteza.', category: 'afternoon', completed: false },
  { id: 11, time: '09:30 PM', title: 'Noche & Skincare rotativo', desc: 'Noches Retinol + CeraVe PM vs Noches Concha Nácar + Teatrical Aclaradora. Perspirex/Drysol (2 veces por semana).', category: 'night', completed: false },
  { id: 'oral-night', time: '09:45 PM', title: 'Limpieza oral después de la cena (nocturna)', desc: 'Hilo dental, raspador lingual de cobre/acero, cepillo suave a 45° con pasta dental preventiva y enjuague bucal sin alcohol antes de dormir.', category: 'night', completed: false },
  { id: 12, time: '10:00 PM', title: 'Citrato de Magnesio & Relajación', desc: 'Tomar magnesio, elevar piernas a 90° por 10 min y descanso zen.', category: 'night', completed: false }
];

const initialHousehold = [
  {
    id: 'h-1',
    name: 'Papel Higiénico Premium',
    category: 'Higiene',
    stores: [
      { storeName: 'Costco', variety: 'Kirkland Signature', price: 450, quantity: 40, unitPrice: 450 / 40, updatedAt: '2026-10-18' },
      { storeName: "Sam's Club", variety: "Member's Mark", price: 420, quantity: 32, unitPrice: 420 / 32, updatedAt: '2026-10-22' },
      { storeName: 'Tiendas 3B', variety: 'Suavel / Nuestro Campo', price: 95, quantity: 8, unitPrice: 95 / 8, updatedAt: '2026-10-25' }
    ],
    pendingStores: [
      { storeName: 'Bodega Aurrera', suggestedVariety: 'Regio Luxury / Great Value 32 rollos', reason: 'Verificar si el paquete grande baja el costo por rollo.', addedAt: '2026-10-28' }
    ],
    preferredStore: "Sam's Club",
    repurchaseVerdict: 'yes',
    notes: 'El de Sam\'s es más suave aunque el de Costco sea marginalmente más barato por rollo.'
  },
  {
    id: 'h-2',
    name: 'Crema Hidratante Facial CeraVe',
    category: 'Skincare',
    stores: [
      { storeName: 'Farmacias Guadalajara', variety: 'CeraVe Loción 473ml', price: 380, quantity: 1, unitPrice: 380, updatedAt: '2026-10-12' },
      { storeName: 'Amazon', variety: 'CeraVe Loción 473ml', price: 320, quantity: 1, unitPrice: 320, updatedAt: '2026-10-27' }
    ],
    pendingStores: [
      { storeName: 'Costco', suggestedVariety: 'Dúo CeraVe Tarro / Loción', reason: 'Revisar paquete doble dermatológico en farmacia de Costco.', addedAt: '2026-10-29' }
    ],
    preferredStore: 'Amazon',
    repurchaseVerdict: 'yes',
    notes: 'Textura excelente, rinde varios meses.'
  },
  {
    id: 'h-3',
    name: 'Pasta Dental Preventiva',
    category: 'Dental',
    stores: [
      { storeName: 'Bodega Aurrera', variety: 'Colgate Total 12', price: 65, quantity: 1, unitPrice: 65, updatedAt: '2026-10-15' },
      { storeName: 'Tiendas 3B', variety: 'Colgate Triple Acción', price: 45, quantity: 1, unitPrice: 45, updatedAt: '2026-10-26' }
    ],
    preferredStore: 'Tiendas 3B',
    repurchaseVerdict: 'yes',
    notes: 'Limpieza dental profunda al mejor precio.'
  },
  {
    id: 'h-4',
    name: 'Jamón',
    category: 'Despensa',
    stores: [
      { storeName: 'Walmart', variety: 'Pechuga de Pavo San Rafael', price: 82.50, quantity: 250, unitPrice: 82.50 / 250, updatedAt: '2026-10-20' },
      { storeName: 'Costco', variety: 'Pechuga de Pavo San Rafael', price: 260.00, quantity: 1000, unitPrice: 260.00 / 1000, updatedAt: '2026-10-24' },
      { storeName: 'Bodega Aurrera', variety: 'FUD Virginia de Pavo', price: 54.00, quantity: 250, unitPrice: 54.00 / 250, updatedAt: '2026-10-19' },
      { storeName: 'Chedraui', variety: 'Pierna Peñaranda Selecto', price: 115.00, quantity: 200, unitPrice: 115.00 / 200, updatedAt: '2026-10-14' }
    ],
    pendingStores: [
      { storeName: "Sam's Club", suggestedVariety: "FUD Virginia / Member's Mark Pechuga de Pavo 1kg", reason: 'Comparar precio por kilo frente al paquete de Costco y Aurrera.', addedAt: '2026-10-30' },
      { storeName: 'Tiendas 3B', suggestedVariety: 'Jamón de Pavo Nuestro Campo / FUD', reason: 'Verificar presentación económica de 250g o 500g.', addedAt: '2026-10-30' }
    ],
    favoriteVariety: 'Pechuga de Pavo San Rafael',
    varietyOpinions: {
      'Pechuga de Pavo San Rafael': {
        opinion: 'Es mi favorito hasta ahorita, sabor suave y magro, no se reseca.',
        rating: 'favorite',
        isFavorite: true
      },
      'FUD Virginia de Pavo': {
        opinion: 'Económico y rico para quesadillas o sándwiches rápidos.',
        rating: 'liked',
        isFavorite: false
      },
      'Pierna Peñaranda Selecto': {
        opinion: 'Muy buen sabor gourmet aunque más salado, excelente para tablas de quesos.',
        rating: 'liked',
        isFavorite: false
      }
    },
    preferredStore: 'Costco',
    repurchaseVerdict: 'yes',
    notes: 'San Rafael para diario, Peñaranda para botanas especiales.'
  },
  {
    id: 'h-5',
    name: 'Jabón',
    category: 'Higiene',
    stores: [
      { storeName: 'Walmart', variety: 'Sedal Hidratación', price: 32.00, quantity: 3, unitPrice: 32 / 3, updatedAt: '2026-10-17' },
      { storeName: 'Bodega Aurrera', variety: 'Dove Original', price: 58.00, quantity: 4, unitPrice: 58 / 4, updatedAt: '2026-10-21' }
    ],
    pendingStores: [
      { storeName: 'Costco', suggestedVariety: 'Dove Paquete 12 barras / Kirkland Body Soap', reason: 'Revisar costo por barra en paquete grande.', addedAt: '2026-10-29' }
    ],
    favoriteVariety: 'Dove Original',
    varietyOpinions: {
      'Dove Original': {
        opinion: 'Super humectante, no reseca la piel.',
        rating: 'favorite',
        isFavorite: true
      },
      'Sedal Hidratación': {
        opinion: 'Aroma fresco y duradero.',
        rating: 'liked',
        isFavorite: false
      }
    },
    preferredStore: 'Walmart',
    repurchaseVerdict: 'yes',
    notes: 'Comprar paquete múltiple en Walmart.'
  }
];

const initialExperiences = [
  {
    id: 'exp-1',
    name: 'Café Filtrado V60 (Chiapas)',
    type: 'place',
    category: 'Cafeterías',
    status: 'completed',
    rating: 5,
    cost: '$$',
    verdict: 'yes',
    placeOrBrand: 'Cafetería de Especialidad Centro',
    date: '2026-08-10',
    notes: 'Excelente extracción balanceada, notas a frutos rojos y cacao.'
  },
  {
    id: 'exp-2',
    name: 'Crema Corporal Almendras',
    type: 'product',
    category: 'Cuidado Personal',
    status: 'completed',
    rating: 5,
    cost: '$$$',
    verdict: 'yes',
    placeOrBrand: 'L\'Occitane',
    date: '2026-08-15',
    notes: 'Huele espectacular y repara talones agrietados. Vale cada peso.'
  },
  {
    id: 'exp-3',
    name: 'Perfume Árabe Yara',
    type: 'product',
    category: 'Tiendas Especializadas',
    status: 'pending',
    rating: 0,
    cost: '$$',
    verdict: 'maybe',
    placeOrBrand: 'Lattafa / Armaf',
    notes: 'Perfume frutal dulce muy recomendado en foros geek chic. Pendiente de probar.'
  }
];

const initialWardrobe = [
  { id: 'w-1', name: 'Playera de Evangelion Eva-01', category: 'tops', isClean: true, color: 'Negro con morado', tags: ['anime', 'geek', 'algodón'] },
  { id: 'w-2', name: 'Playera Serial Experiments Lain', category: 'tops', isClean: true, color: 'Blanco', tags: ['anime', 'geek'] },
  { id: 'w-3', name: 'Sudadera Oversize Gris con Forro Satén', category: 'outerwear', isClean: true, color: 'Gris', tags: ['satén', 'anti-frizz', 'cómodo'] },
  { id: 'w-4', name: 'Pantalón Cargo Tiro Alto', category: 'bottoms', isClean: true, color: 'Negro', tags: ['cargo', 'bolsillos'] },
  { id: 'w-5', name: 'Leggings de Compresión Gruesos', category: 'bottoms', isClean: true, color: 'Azul Marino', tags: ['compresión', 'gruesos'] },
  { id: 'w-6', name: 'Blazer Estructurado Joya', category: 'outerwear', isClean: true, color: 'Rojo Vino', tags: ['joya', 'estructurado'] },
  { id: 'w-7', name: 'Tenis Blancos Limpios', category: 'footwear', isClean: true, color: 'Blanco', tags: ['básicos', 'piel'] },
  { id: 'w-8', name: 'Botas de Piel', category: 'footwear', isClean: true, color: 'Negro', tags: ['cuero', 'casual'] },
  { id: 'w-9', name: 'Mochila Reforzada Doble Laptop', category: 'accessories', isClean: true, color: 'Negro', tags: ['viaje', 'trabajo'] },
  { id: 'w-10', name: 'Scrunchie de Satén', category: 'accessories', isClean: true, color: 'Verde Salvia', tags: ['satén', 'anti-frizz'] }
];

const initialSelfCareActivities = [
  {
    id: 'sc-1',
    title: 'Manicura & Pedicura Casera',
    frequency: 'weekly',
    daysInterval: 7,
    lastCompletedDate: '2026-08-28',
    category: 'beauty',
    notes: 'Limado suave, nutrición de cutículas y cuidado de uñas.',
    protocol: 'Usa el esmalte amargo Mavala Stop y el anillo de enfoque/fidget si sientes ansiedad por morder tus uñas o jalar tu cabello (Protocolo Contra Ansiedad).'
  },
  {
    id: 'sc-2',
    title: 'Masajes / Drenaje Linfático',
    frequency: 'monthly',
    daysInterval: 30,
    lastCompletedDate: '2026-08-10',
    category: 'wellness',
    notes: 'Sesión para desinflamar, reactivar circulación y liberar toxinas y tensión muscular.',
    protocol: 'Masaje manual o drenaje linfático suave. Mantener hidratación de 500ml de agua post-sesión.'
  },
  {
    id: 'sc-3',
    title: 'Corte de Cabello & Diseño de Cejas',
    frequency: 'quarterly',
    daysInterval: 90,
    lastCompletedDate: '2026-06-15',
    category: 'hair',
    notes: 'Despunte saludable de puntas 1b/1c y perfilado de cejas simétrico.',
    protocol: 'Corte de puntas para prevenir horzuela sin perder largo. Evitar adelgazar en exceso.'
  },
  {
    id: 'sc-4',
    title: 'Oftalmólogo (Salud Visual)',
    frequency: 'annual',
    daysInterval: 365,
    lastCompletedDate: '2025-11-20',
    category: 'health',
    notes: 'Monitoreo de agudeza visual, presión intraocular y salud de córnea tras fatiga por pantallas.',
    protocol: 'Chequeo preventivo anual con cirujano oftalmólogo.'
  },
  {
    id: 'sc-5',
    title: 'Ginecólogo (Control Preventivo)',
    frequency: 'annual',
    daysInterval: 365,
    lastCompletedDate: '2025-10-12',
    category: 'health',
    notes: 'Chequeo preventivo, ultrasonido pélvico y Papanicolaou.',
    protocol: 'Agendar preferentemente en la primera semana posterior al fin del ciclo menstrual.'
  },
  {
    id: 'sc-6',
    title: 'Podólogo / Salud de Pies',
    frequency: 'annual',
    daysInterval: 365,
    lastCompletedDate: '2026-02-05',
    category: 'health',
    notes: 'Cuidado clínico de pies, eliminación de callosidades y salud ungueal.',
    protocol: 'Revisión podológica preventiva anual.'
  },
  {
    id: 'sc-7',
    title: 'Odontología (Limpieza & Bruxismo)',
    frequency: 'biannual',
    daysInterval: 180,
    lastCompletedDate: '2026-03-10',
    category: 'health',
    notes: 'Limpieza dental profunda y ajuste de guarda oclusiva nocturna rígida.',
    protocol: 'Chequeo semestral para prevenir desgaste dental por estrés o tensión mandibular.'
  }
];

const initialHealthSymptoms = [
  {
    id: 'hlth-1',
    title: 'Molestia en espalda baja y tobillo derecho al manejar',
    category: 'pain_posture',
    bodyZone: 'Espalda baja / Lumbar',
    painLevel: 6,
    trigger: 'Al manejar (>30 min)',
    frequency: 'Al realizar la actividad',
    notes: 'Rigidez en zona lumbar L4-S1 y sobretensión en tendón de Aquiles derecho por uso constante del acelerador en tráfico.',
    status: 'active',
    createdAt: '2026-08-20',
    aiTriage: {
      specialist: 'Ortopedista / Fisioterapeuta o Fisiatra',
      specialistDescription: 'Especialista en biomecánica articular y ergonomía de columna y extremidades inferiores.',
      priority: 'Atención Recomendada',
      physiologicalExplanation: 'La conducción prolongada somete al pie derecho a una flexión dorsal continua sobre los pedales, tensando la cadena posterior y aplanando la curva lumbar por falta de apoyo en el respaldo del auto.',
      immediateReliefTips: [
        'Ajustar la distancia del asiento del auto: rodillas a 120° con talón apoyado firmemente frente al freno.',
        'Colocar un cojín o toalla enrollada en la curva lumbar baja del asiento del automóvil.',
        'Realizar pausas activas cada 45-60 min: estiramiento de isquiotibiales y círculos suaves de tobillo.',
        'Aplicar compresas tibias por 15 minutos en la noche en la zona lumbar.'
      ],
      consultationQuestions: [
        '¿Recomienda una radiografía de columna lumbosacra o ecografía de tobillo para descartar pinzamiento o tendinopatía?',
        '¿Qué ejercicios de fortalecimiento de core y glúteos debo realizar para proteger la espalda baja?',
        '¿Sería beneficioso usar plantillas ortopédicas personalizadas para manejar y caminar?'
      ],
      lifestyleHabits: [
        'Evitar llevar objetos o carteras en los bolsillos traseros al sentarse.',
        'Ajustar la altura del volante para relajar hombros y trapecios.'
      ],
      redFlags: 'Dolor que baje con adormecimiento u hormigueo por la pierna hacia los dedos del pie o pérdida de fuerza.'
    }
  },
  {
    id: 'hlth-2',
    title: 'Piel reseca y talones agrietados',
    category: 'aesthetic_skin',
    bodyZone: 'Piel (Talones / Manos / Cuerpo)',
    painLevel: 4,
    trigger: 'En clima seco o con aire acondicionado',
    frequency: 'Diario / Constante',
    notes: 'Piel tirante en extremidades y engrosamiento/resequedad en talones a pesar de usar crema hidratante estándar.',
    status: 'treatment',
    createdAt: '2026-08-22',
    aiTriage: {
      specialist: 'Dermatólogo Clínico',
      specialistDescription: 'Médico especialista en barrera cutánea, queratodermias y cosmecéutica de grado dermatológico.',
      priority: 'Preventivo',
      physiologicalExplanation: 'Pérdida de agua transepidérmica e hiperqueratosis en zonas de apoyo mecánico (talones) por déficit de ceramidas y factores naturales de hidratación.',
      immediateReliefTips: [
        'Aplicar crema emoliente con Urea al 10% - 20% sobre la piel ligeramente húmeda tras salir de la ducha.',
        'Evitar el uso de agua excesivamente caliente al bañarse y usar syndets sin fragancias abrasivas.',
        'Usar calcetines de algodón suaves tras la crema de urea para potenciar la absorción nocturna.'
      ],
      consultationQuestions: [
        '¿Qué porcentaje de urea o ácido láctico es el más recomendable para mi tipo de piel?',
        '¿Requiere descartar eccema asteatósico o dermatitis de contacto?'
      ],
      lifestyleHabits: [
        'Mantener ingesta hídrica de al menos 2.5 litros de agua al día.',
        'Duchas breves menores a 8 minutos.'
      ],
      redFlags: 'Fisuras sangrantes profundas o signos de infección con calor y enrojecimiento.'
    }
  },
  {
    id: 'hlth-3',
    title: 'Frizz capilar y encrespamiento estático (Cabello 1b/1c)',
    category: 'aesthetic_skin',
    bodyZone: 'Cabello & Cuero cabelludo',
    painLevel: 3,
    trigger: 'En clima seco o con aire acondicionado',
    frequency: 'Frecuente (3-4 veces por semana)',
    notes: 'Cabello lacio/ondulado fino con tendencia al frizz en la coronilla y puntas abiertas.',
    status: 'active',
    createdAt: '2026-08-25',
    aiTriage: {
      specialist: 'Tricólogo / Dermatólogo Capilar',
      specialistDescription: 'Especialista en estructura del tallo piloso, cutícula capilar y salud del cuero cabelludo.',
      priority: 'Preventivo',
      physiologicalExplanation: 'La cutícula capilar deshidratada o porosa absorbe la humedad ambiental de forma desigual, generando dilatación de la fibra y encrespamiento estático típico del patrón 1b/1c.',
      immediateReliefTips: [
        'Dormir con funda de almohada o gorro de satén para eliminar la fricción mecánica.',
        'Secar únicamente con toalla de microfibra presionando suavemente sin frotar.',
        'Sellar puntas con 2 gotas de aceite de argán o jojoba tras el acondicionador sin enjuague.'
      ],
      consultationQuestions: [
        '¿Qué tratamiento de reestructuración lipídica o botox capilar de consultorio recomienda?',
        '¿Presento porosidad alta que requiera selladores de cutícula específicos?'
      ],
      lifestyleHabits: [
        'Cepillado suave con cepillo de cerdas de madera natural dos veces al día.',
        'Uso de protector térmico antes de la secadora.'
      ],
      redFlags: 'Caída de cabello en mechones abundantes o áreas circulares con descamación.'
    }
  },
  {
    id: 'hlth-4',
    title: 'Tensión mandibular y bruxismo matutino',
    category: 'general',
    bodyZone: 'Rostro / Mandíbula (ATM)',
    painLevel: 5,
    trigger: 'Al despertar por las mañanas',
    frequency: 'Diario / Constante',
    notes: 'Despertar con rigidez en maseteros, cansancio en la mandíbula y dolor de cabeza tensional leve.',
    status: 'active',
    createdAt: '2026-08-26',
    aiTriage: {
      specialist: 'Odontólogo Especialista en ATM / Rehabilitación Oral',
      specialistDescription: 'Especialista en articulación temporomandibular, oclusión y protección contra el desgaste dental nocturno.',
      priority: 'Atención Recomendada',
      physiologicalExplanation: 'Hiperactividad de los músculos maseteros y temporales durante la fase REM del sueño que comprime el disco articular de la ATM y desgasta el esmalte dental.',
      immediateReliefTips: [
        'Compresas tibias en los lados de la cara (músculos maseteros) 10 minutos antes de dormir.',
        'Posición de descanso lingual: lengua suavemente pegada al paladar superior sin apretar dientes.',
        'Tomar citrato de magnesio nocturno para favorecer la relajación muscular profunda.'
      ],
      consultationQuestions: [
        '¿Presento desgaste oclusal en las piezas dentales que amerite guarda rígida de acrílico?',
        '¿Se recomienda aplicar fisioterapia maxilofacial o toxina botulínica en maseteros?'
      ],
      lifestyleHabits: [
        'Evitar masticar chicle o morder objetos duros.',
        'Higiene del sueño sin pantallas 30 minutos antes de acostarse.'
      ],
      redFlags: 'Bloqueo articular que impida abrir o cerrar la boca o chasquido agudo con dolor al comer.'
    }
  }
];

const VALID_MODULES = [
  'schedule',
  'pet',
  'nutrition',
  'aromatherapy',
  'copilot',
  'health',
  'comparator',
  'experiences',
  'wardrobe',
  'manuals',
  'timers',
  'sync'
];

const getInitialActiveModule = () => {
  try {
    const hashMod = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
    if (hashMod && VALID_MODULES.includes(hashMod)) {
      return hashMod;
    }
    const saved = localStorage.getItem('aura-active-module');
    if (saved && VALID_MODULES.includes(saved)) {
      return saved;
    }
  } catch (e) {
    console.warn('Could not read initial active module:', e);
  }
  return 'schedule';
};

export default function App() {
  // Navigation & UI States (persisted across page reloads via URL hash + localStorage)
  const [activeModule, setActiveModule] = useState(getInitialActiveModule);
  const [copilotInitialPrompt, setCopilotInitialPrompt] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toasts, setToasts] = useState([]);
  const toastSeqRef = useRef(0);

  // Persist active tab across reloads and keep URL hash in sync
  useEffect(() => {
    if (!VALID_MODULES.includes(activeModule)) return;
    try {
      localStorage.setItem('aura-active-module', activeModule);
      const targetHash = `#${activeModule}`;
      if (window.location.hash !== targetHash) {
        window.history.replaceState(null, '', targetHash);
      }
    } catch (e) {
      console.warn('Could not persist active module:', e);
    }
  }, [activeModule]);

  useEffect(() => {
    const handleHashChange = () => {
      const hashMod = window.location.hash.replace(/^#\/?/, '').split('?')[0].trim();
      if (hashMod && VALID_MODULES.includes(hashMod)) {
        setActiveModule(hashMod);
      }
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Persistent States loaded from localStorage (with presets fallback)
  const [weight, setWeight] = useState(() => {
    const parsed = safeNumber(localStorage.getItem('aura-weight'), 92.0);
    return parsed > 0 ? parsed : 92.0;
  });

  const [height, setHeight] = useState(() => {
    const parsed = safeNumber(localStorage.getItem('aura-height'), 1.60);
    return parsed > 0 ? parsed : 1.60;
  });

  const [waterIntake, setRawWaterIntake] = useState(() => {
    const parsed = safeNumber(localStorage.getItem('aura-water'), 0);
    return Math.max(0, Math.round(parsed));
  });

  const setWaterIntake = (valOrUpdater) => {
    setRawWaterIntake(prev => {
      const safePrev = Math.max(0, Math.round(safeNumber(prev, 0)));
      const rawNext = typeof valOrUpdater === 'function' ? valOrUpdater(safePrev) : valOrUpdater;
      const numNext = Number(rawNext);
      if (!Number.isFinite(numNext)) return safePrev;
      const clamped = Math.max(0, Math.round(numNext));
      try {
        const now = Date.now();
        lastLocalUpdateRef.current = now;
        localStorage.setItem('aura-water', clamped.toString());
        localStorage.setItem('aura-last-updated', now.toString());
      } catch (e) {
        console.warn('Could not immediately persist water intake:', e);
      }
      return clamped;
    });
  };

  const getSavedArray = (key, fallback) => {
    const saved = localStorage.getItem(key);
    if (!saved) return fallback;
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) return parsed;
    } catch (e) {
      console.warn(`Error parsing localStorage key "${key}":`, e);
    }
    return fallback;
  };

  const pendingMigrationPushRef = useRef(false);

  const parseScheduleTimeMinutes = (timeStr = '') => {
    const match = String(timeStr || '').trim().match(/(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!match) return -1;
    let h = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const period = (match[3] || '').toUpperCase();
    if (period === 'PM' && h < 12) h += 12;
    if (period === 'AM' && h === 12) h = 0;
    return h * 60 + m;
  };

  const ensurePostMealOralHygiene = (rawList, { storageFlag = 'aura-migrated-oral-meals-v2' } = {}) => {
    const sanitized = sanitizeScheduleList(rawList);
    if (localStorage.getItem(storageFlag) === 'true') {
      return { list: sanitized, didMigrate: false };
    }
    const isOralEntry = (it) =>
      /higiene\s+(oral|dental|bucal)|limpieza\s+(oral|dental|bucal)|cepillado|lavar.*dientes|hilo\s+dental|pasta\s+dental/i.test(
        `${it?.title || ''} ${it?.desc || ''}`
      );
    const hasPostBreakfastOral = sanitized.some(
      it =>
        it.category === 'morning' &&
        isOralEntry(it) &&
        (/desayuno|despu[eé]s\s+de|post/i.test(`${it.title || ''} ${it.desc || ''}`) ||
          parseScheduleTimeMinutes(it.time) >= 510)
    );
    const hasAfternoonOral = sanitized.some(it => it.category === 'afternoon' && isOralEntry(it));
    const hasNightOral = sanitized.some(it => it.category === 'night' && isOralEntry(it));

    const toAppend = [];
    if (!hasPostBreakfastOral) {
      toAppend.push({
        id: 'oral-post-breakfast',
        time: '09:15 AM',
        title: 'Limpieza oral después del desayuno',
        desc: 'Enjuague con agua tras el desayuno (esperar 20-30 min para proteger el esmalte), cepillo suave a 45° con pasta dental preventiva e hilo dental.',
        category: 'morning',
        completed: false
      });
    }
    if (!hasAfternoonOral) {
      toAppend.push({
        id: 'oral-afternoon',
        time: '03:00 PM',
        title: 'Limpieza oral después de la comida',
        desc: 'Enjuague con agua tras la comida (esperar 20-30 min para proteger el esmalte), cepillo suave a 45° con pasta dental preventiva e hilo dental.',
        category: 'afternoon',
        completed: false
      });
    }
    if (!hasNightOral) {
      toAppend.push({
        id: 'oral-night',
        time: '09:45 PM',
        title: 'Limpieza oral después de la cena (nocturna)',
        desc: 'Hilo dental, raspador lingual de cobre/acero, cepillo suave a 45° con pasta dental preventiva y enjuague bucal sin alcohol antes de dormir.',
        category: 'night',
        completed: false
      });
    }

    try {
      localStorage.setItem(storageFlag, 'true');
    } catch (e) {}
    if (toAppend.length === 0) return { list: sanitized, didMigrate: false };

    const merged = sanitizeScheduleList([...sanitized, ...toAppend]);
    try {
      localStorage.setItem('aura-schedule', JSON.stringify(merged));
      localStorage.setItem('aura-last-updated', Date.now().toString());
    } catch (e) {
      console.warn('Could not persist migrated oral hygiene schedule:', e);
    }
    return { list: merged, didMigrate: true };
  };

  const formatMinutesTo12h = (totalMins) => {
    const safe = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)));
    const h24 = Math.floor(safe / 60);
    const m = safe % 60;
    const period = h24 >= 12 ? 'PM' : 'AM';
    const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
    return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${period}`;
  };

  // Ensure morning routine order: Pesaje en ayunas -> Higiene oral matutina -> Hidratación primaria
  const ensureMorningWeighOralHydrationOrder = (
    rawList,
    { storageFlag = 'aura-migrated-morning-order-v1' } = {}
  ) => {
    const sanitized = sanitizeScheduleList(rawList);
    if (localStorage.getItem(storageFlag) === 'true') {
      return { list: sanitized, didMigrate: false };
    }

    let nextList = sanitized.map(it => ({ ...it }));
    let changed = false;

    const isMorningWakeOral = (it) => {
      if (!it || it.category !== 'morning') return false;
      const text = `${it.title || ''} ${it.desc || ''}`;
      const isOral = /higiene\s+(oral|dental|bucal)|limpieza\s+(oral|dental|bucal)|cepillado|raspador\s+lingual/i.test(text);
      const isPostBreakfast = /desayuno|despu[eé]s\s+de|post/i.test(text) || parseScheduleTimeMinutes(it.time) >= 510;
      return isOral && !isPostBreakfast;
    };

    const isMorningHydration = (it) =>
      it && it.category === 'morning' && /hidrataci[oó]n|agua\s+tibia/i.test(`${it.title || ''} ${it.desc || ''}`);

    const isMorningWeigh = (it) =>
      it && it.category === 'morning' && /pesaje|pesar(se|me)?/i.test(`${it.title || ''} ${it.desc || ''}`);

    const oralIdx = nextList.findIndex(isMorningWakeOral);
    const oralItem = oralIdx >= 0 ? nextList[oralIdx] : null;
    const oralMins = oralItem ? parseScheduleTimeMinutes(oralItem.time) : 375; // default 06:15 AM
    const safeOralMins = oralMins >= 0 ? oralMins : 375;

    // Separate combined "Hidratación primaria & Pesaje" block if present
    const combinedIdx = nextList.findIndex(it => isMorningHydration(it) && isMorningWeigh(it));
    if (combinedIdx >= 0) {
      const comb = nextList[combinedIdx];
      const cleanedTitle = String(comb.title || 'Hidratación primaria')
        .replace(/\s*[&+y/-]\s*pesaje\b/gi, '')
        .replace(/\bpesaje\s*[&+y/-]\s*/gi, '')
        .trim() || 'Hidratación primaria';
      const cleanedDesc = String(comb.desc || '')
        .replace(/\s*pesarse\s+en\s+ayunas[^.]*\.?/gi, '')
        .trim() || 'Tomar agua tibia sola o con limón después de la higiene oral matutina.';
      nextList[combinedIdx] = {
        ...comb,
        title: cleanedTitle,
        desc: cleanedDesc
      };
      changed = true;
    }

    // Ensure a dedicated morning weigh-in block exists strictly BEFORE morning oral hygiene
    const weighIdx = nextList.findIndex(it => isMorningWeigh(it) && !isMorningHydration(it));
    const targetWeighMins = Math.max(0, safeOralMins - 5);
    const targetWeighTime = formatMinutesTo12h(targetWeighMins);

    if (weighIdx < 0) {
      nextList.push({
        id: 'morning-weigh-in',
        time: targetWeighTime,
        title: 'Pesaje en ayunas',
        desc: 'Pesarse en ayunas al levantarse (antes de higiene oral e hidratación) para registrar el peso objetivo real.',
        category: 'morning',
        completed: false
      });
      changed = true;
    } else {
      const currentWeighMins = parseScheduleTimeMinutes(nextList[weighIdx].time);
      if (currentWeighMins < 0 || currentWeighMins >= safeOralMins) {
        nextList[weighIdx] = {
          ...nextList[weighIdx],
          time: targetWeighTime
        };
        changed = true;
      }
    }

    // Ensure morning hydration is strictly AFTER morning oral hygiene
    const hydrIdx = nextList.findIndex(isMorningHydration);
    if (hydrIdx >= 0) {
      const currentHydrMins = parseScheduleTimeMinutes(nextList[hydrIdx].time);
      if (currentHydrMins < 0 || currentHydrMins <= safeOralMins) {
        nextList[hydrIdx] = {
          ...nextList[hydrIdx],
          time: formatMinutesTo12h(safeOralMins + 5)
        };
        changed = true;
      }
    }

    try {
      localStorage.setItem(storageFlag, 'true');
    } catch (e) {}

    if (!changed) return { list: sanitized, didMigrate: false };

    const merged = sanitizeScheduleList(nextList);
    try {
      localStorage.setItem('aura-schedule', JSON.stringify(merged));
      localStorage.setItem('aura-last-updated', Date.now().toString());
    } catch (e) {
      console.warn('Could not persist migrated morning routine order:', e);
    }
    return { list: merged, didMigrate: true };
  };

  const applyScheduleMigrations = (rawList, { isCloud = false } = {}) => {
    const oralRes = ensurePostMealOralHygiene(rawList, {
      storageFlag: isCloud ? 'aura-migrated-oral-meals-v2-cloud' : 'aura-migrated-oral-meals-v2'
    });
    const orderRes = ensureMorningWeighOralHydrationOrder(oralRes.list, {
      storageFlag: isCloud ? 'aura-migrated-morning-order-v1-cloud' : 'aura-migrated-morning-order-v1'
    });
    return {
      list: orderRes.list,
      didMigrate: oralRes.didMigrate || orderRes.didMigrate
    };
  };

  const [schedule, setSchedule] = useState(() => {
    const res = applyScheduleMigrations(getSavedArray('aura-schedule', initialSchedule), { isCloud: false });
    if (res.didMigrate) {
      pendingMigrationPushRef.current = true;
    }
    return res.list;
  });

  const [selfCareActivities, setSelfCareActivities] = useState(() =>
    sanitizeSelfCareList(getSavedArray('aura-selfcare', initialSelfCareActivities))
  );

  const [healthSymptoms, setHealthSymptoms] = useState(() =>
    sanitizeHealthSymptomList(getSavedArray('aura-health-tracker', initialHealthSymptoms))
  );

  const [householdItems, setHouseholdItems] = useState(() =>
    sanitizeHouseholdList(getSavedArray('aura-household', initialHousehold))
  );

  const [experiences, setExperiences] = useState(() =>
    sanitizeExperienceList(getSavedArray('aura-experiences', initialExperiences))
  );

  const [wardrobe, setWardrobe] = useState(() =>
    sanitizeWardrobeList(getSavedArray('aura-wardrobe', initialWardrobe))
  );

  const [customOutfits, setCustomOutfits] = useState(() =>
    sanitizeCustomOutfitList(getSavedArray('aura-outfits', []))
  );

  const [customManuals, setCustomManuals] = useState(() =>
    sanitizeManualList(getSavedArray('aura-manuals', []))
  );

  const [customTimers, setCustomTimers] = useState(() =>
    sanitizeTimerList(getSavedArray('aura-timers', []))
  );

  const [nutritionMeals, setNutritionMeals] = useState(() =>
    sanitizeNutritionList(getSavedArray('aura-nutrition-meals', []))
  );

  const [nutritionProfile, setNutritionProfile] = useState(() => {
    const saved = localStorage.getItem('aura-nutrition-profile');
    try {
      return saved ? sanitizeNutritionProfile(JSON.parse(saved)) : sanitizeNutritionProfile({});
    } catch (e) {
      return sanitizeNutritionProfile({});
    }
  });

  const [dailyNutritionLogs, setDailyNutritionLogs] = useState(() =>
    sanitizeDailyNutritionLogList(getSavedArray('aura-nutrition-logs', []))
  );

  const [userOils, setUserOils] = useState(() =>
    sanitizeAromatherapyInventory(getSavedArray('aura-user-oils', []))
  );

  const [customBlends, setCustomBlends] = useState(() =>
    sanitizeAromatherapyBlendList(getSavedArray('aura-custom-blends', []))
  );

  const [petData, setPetData] = useState(() => {
    const saved = localStorage.getItem('aura-pet-data');
    try {
      return saved ? sanitizePetData(JSON.parse(saved)) : sanitizePetData({});
    } catch (e) {
      return sanitizePetData({});
    }
  });

  // Sync petData to localStorage
  useEffect(() => {
    localStorage.setItem('aura-pet-data', JSON.stringify(petData));
  }, [petData]);

  // Bag & Exit Essentials state (Cosas para salir de casa)
  const [bagEssentials, setBagEssentials] = useState(() =>
    sanitizeBagEssentialsList(getSavedArray('aura-bag-essentials', defaultBagEssentials))
  );

  useEffect(() => {
    localStorage.setItem('aura-bag-essentials', JSON.stringify(bagEssentials));
  }, [bagEssentials]);

  const [showBagModal, setShowBagModal] = useState(false);

  // Sync aromatherapy to localStorage
  useEffect(() => {
    localStorage.setItem('aura-user-oils', JSON.stringify(userOils));
  }, [userOils]);

  useEffect(() => {
    localStorage.setItem('aura-custom-blends', JSON.stringify(customBlends));
  }, [customBlends]);

  // Sync nutrition to localStorage
  useEffect(() => {
    localStorage.setItem('aura-nutrition-meals', JSON.stringify(nutritionMeals));
  }, [nutritionMeals]);

  useEffect(() => {
    localStorage.setItem('aura-nutrition-profile', JSON.stringify(nutritionProfile));
  }, [nutritionProfile]);

  useEffect(() => {
    localStorage.setItem('aura-nutrition-logs', JSON.stringify(dailyNutritionLogs));
  }, [dailyNutritionLogs]);

  // Sync health symptoms to localStorage
  useEffect(() => {
    localStorage.setItem('aura-health-tracker', JSON.stringify(healthSymptoms));
  }, [healthSymptoms]);

  // ==========================================
  // CLOUD SYNC STATE DECLARATIONS
  // ==========================================
  const [firebaseConfig, setFirebaseConfig] = useState(() => {
    const saved = localStorage.getItem('aura-firebase-config');
    return saved ? JSON.parse(saved) : {
      apiKey: '',
      projectId: '',
      authDomain: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
      syncKey: ''
    };
  });

  const [isSyncActive, setIsSyncActive] = useState(() => {
    return localStorage.getItem('aura-sync-active') === 'true';
  });

  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = useState(() => {
    const saved = localStorage.getItem('aura-sync-auto');
    return saved ? saved === 'true' : true;
  });

  const [syncLoading, setSyncLoading] = useState(false);
  const [lastSyncTime, setLastSyncTime] = useState(() => {
    return localStorage.getItem('aura-last-sync-time') || '';
  });

  const [db, setDb] = useState(null);

  // Sync control refs to prevent race conditions and unwanted auto-overwrites
  const isInitialMountRef = useRef(true);
  const isRemoteUpdateRef = useRef(false);
  const lastLocalUpdateRef = useRef(parseInt(localStorage.getItem('aura-last-updated') || '0', 10));

  const [geminiApiKey, setGeminiApiKey] = useState(() => {
    return localStorage.getItem('aura-gemini-key') || '';
  });

  // Sync state to localStorage
  useEffect(() => {
    localStorage.setItem('aura-gemini-key', geminiApiKey);
  }, [geminiApiKey]);

  useEffect(() => {
    localStorage.setItem('aura-firebase-config', JSON.stringify(firebaseConfig));
  }, [firebaseConfig]);

  useEffect(() => {
    localStorage.setItem('aura-sync-active', isSyncActive.toString());
  }, [isSyncActive]);

  useEffect(() => {
    localStorage.setItem('aura-sync-auto', isAutoSyncEnabled.toString());
  }, [isAutoSyncEnabled]);

  useEffect(() => {
    localStorage.setItem('aura-last-sync-time', lastSyncTime);
  }, [lastSyncTime]);

  // Dynamic Firebase Initialization
  useEffect(() => {
    if (!isSyncActive) {
      setDb(null);
      return;
    }

    const { apiKey, projectId, syncKey } = firebaseConfig;
    if (!apiKey || !projectId || !syncKey) {
      setIsSyncActive(false);
      return;
    }

    try {
      const appName = 'aura-nexus-sync';
      const app = getApps().find(a => a.name === appName) 
        ? getApp(appName) 
        : initializeApp(firebaseConfig, appName);
      
      const firestoreInstance = getFirestore(app);
      setDb(firestoreInstance);
      showToast('success', 'Nube Conectada', 'Estableciendo comunicación con Cloud Firestore.');
    } catch (error) {
      console.error("Firebase init error:", error);
      showToast('error', 'Error de Conexión', 'No se pudo conectar a Firebase. Verifica la configuración.');
      setIsSyncActive(false);
    }
  }, [isSyncActive, firebaseConfig]);

  const safeSetLocalStorage = (key, valueStr) => {
    try {
      localStorage.setItem(key, valueStr);
    } catch (err) {
      console.warn(`localStorage quota reached while saving ${key}, freeing cache...`, err);
      try {
        localStorage.removeItem('aura-copilot-messages');
        localStorage.setItem(key, valueStr);
      } catch (retryErr) {
        console.error(`Failed to persist ${key} to localStorage:`, retryErr);
      }
    }
  };

  // Helper pack/unpack methods
  const getSyncData = () => {
    return {
      weight,
      height,
      waterIntake,
      schedule,
      selfCareActivities: selfCareActivities || [],
      healthSymptoms: healthSymptoms || [],
      householdItems,
      experiences,
      wardrobe,
      customOutfits,
      customManuals,
      customTimers,
      nutritionMeals: nutritionMeals || [],
      nutritionProfile: nutritionProfile || {},
      dailyNutritionLogs: dailyNutritionLogs || [],
      userOils: userOils || [],
      customBlends: customBlends || [],
      petData: petData || {},
      bagEssentials: bagEssentials || defaultBagEssentials,
      geminiApiKey: (geminiApiKey || localStorage.getItem('aura-gemini-key') || '').trim(),
      lastUpdated: Date.now()
    };
  };

  const buildSafeCloudPayload = (timestamp) => {
    const raw = {
      ...getSyncData(),
      lastUpdated: timestamp
    };
    const clean = JSON.parse(JSON.stringify(raw));
    const serialized = JSON.stringify(clean);
    // Protect against Firestore 1MB document limit when many photos are uploaded
    if (serialized.length > 850000) {
      if (Array.isArray(clean.customOutfits)) {
        clean.customOutfits = clean.customOutfits.map(o => (o && o.image ? { ...o, image: null } : o));
      }
      if ( JSON.stringify(clean).length > 850000 && Array.isArray(clean.wardrobe)) {
        clean.wardrobe = clean.wardrobe.map(w => (w && w.image ? { ...w, image: null } : w));
      }
    }
    return clean;
  };

  const setAllStatesFromData = (data) => {
    if (!data) return;
    if (data.weight !== undefined) {
      const w = safeNumber(data.weight, 92.0);
      setWeight(w);
      localStorage.setItem('aura-weight', w.toString());
    }
    if (data.height !== undefined) {
      const h = safeNumber(data.height, 1.60);
      setHeight(h);
      localStorage.setItem('aura-height', h.toString());
    }
    if (data.waterIntake !== undefined) {
      const wt = Math.max(0, Math.round(safeNumber(data.waterIntake, 0)));
      setRawWaterIntake(wt);
      localStorage.setItem('aura-water', wt.toString());
    }
    if (Array.isArray(data.schedule)) {
      const migrated = applyScheduleMigrations(data.schedule, { isCloud: true });
      setSchedule(migrated.list);
      localStorage.setItem('aura-schedule', JSON.stringify(migrated.list));
      if (migrated.didMigrate) {
        pendingMigrationPushRef.current = true;
      }
    }
    if (Array.isArray(data.selfCareActivities)) {
      const sanitized = sanitizeSelfCareList(data.selfCareActivities);
      setSelfCareActivities(sanitized);
      localStorage.setItem('aura-selfcare', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.healthSymptoms)) {
      const sanitized = sanitizeHealthSymptomList(data.healthSymptoms);
      setHealthSymptoms(sanitized);
      localStorage.setItem('aura-health-tracker', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.householdItems)) {
      const sanitized = sanitizeHouseholdList(data.householdItems);
      setHouseholdItems(sanitized);
      localStorage.setItem('aura-household', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.experiences)) {
      const sanitized = sanitizeExperienceList(data.experiences);
      setExperiences(sanitized);
      localStorage.setItem('aura-experiences', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.wardrobe)) {
      const sanitized = sanitizeWardrobeList(data.wardrobe);
      setWardrobe(sanitized);
      localStorage.setItem('aura-wardrobe', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.customOutfits)) {
      const sanitized = sanitizeCustomOutfitList(data.customOutfits);
      setCustomOutfits(sanitized);
      localStorage.setItem('aura-outfits', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.customManuals)) {
      const sanitized = sanitizeManualList(data.customManuals);
      setCustomManuals(sanitized);
      localStorage.setItem('aura-manuals', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.customTimers)) {
      const sanitized = sanitizeTimerList(data.customTimers);
      setCustomTimers(sanitized);
      localStorage.setItem('aura-timers', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.nutritionMeals)) {
      const sanitized = sanitizeNutritionList(data.nutritionMeals);
      setNutritionMeals(sanitized);
      localStorage.setItem('aura-nutrition-meals', JSON.stringify(sanitized));
    }
    if (data.nutritionProfile && typeof data.nutritionProfile === 'object') {
      const sanitized = sanitizeNutritionProfile(data.nutritionProfile);
      setNutritionProfile(sanitized);
      localStorage.setItem('aura-nutrition-profile', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.dailyNutritionLogs)) {
      const sanitized = sanitizeDailyNutritionLogList(data.dailyNutritionLogs);
      setDailyNutritionLogs(sanitized);
      localStorage.setItem('aura-nutrition-logs', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.userOils)) {
      const sanitized = sanitizeAromatherapyInventory(data.userOils);
      setUserOils(sanitized);
      localStorage.setItem('aura-user-oils', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.customBlends)) {
      const sanitized = sanitizeAromatherapyBlendList(data.customBlends);
      setCustomBlends(sanitized);
      localStorage.setItem('aura-custom-blends', JSON.stringify(sanitized));
    }
    if (data.petData && typeof data.petData === 'object') {
      const sanitized = sanitizePetData(data.petData);
      setPetData(sanitized);
      localStorage.setItem('aura-pet-data', JSON.stringify(sanitized));
    }
    if (Array.isArray(data.bagEssentials)) {
      const sanitized = sanitizeBagEssentialsList(data.bagEssentials);
      setBagEssentials(sanitized);
      localStorage.setItem('aura-bag-essentials', JSON.stringify(sanitized));
    }
    if (typeof data.geminiApiKey === 'string' && data.geminiApiKey.trim()) {
      setGeminiApiKey(data.geminiApiKey.trim());
      localStorage.setItem('aura-gemini-key', data.geminiApiKey.trim());
    }
  };

  const handlePull = async () => {
    if (!db || !firebaseConfig.syncKey) {
      showToast('error', 'Error', 'La base de datos no está inicializada o falta la clave.');
      return;
    }
    setSyncLoading(true);
    try {
      const docRef = doc(db, 'users', firebaseConfig.syncKey);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const cloudData = docSnap.data();
        isRemoteUpdateRef.current = true;
        const cloudTimestamp = cloudData.lastUpdated || Date.now();
        lastLocalUpdateRef.current = cloudTimestamp;
        localStorage.setItem('aura-last-updated', cloudTimestamp.toString());
        
        setAllStatesFromData(cloudData);
        setTimeout(() => {
          isRemoteUpdateRef.current = false;
        }, 150);
        const timeStr = new Date().toLocaleTimeString();
        setLastSyncTime(timeStr);
        showToast('success', 'Sincronizado', 'Datos descargados de la nube con éxito.');
      } else {
        showToast('warning', 'Sin Registro', 'No hay datos guardados para esta clave en la nube.');
      }
    } catch (error) {
      console.error("Pull error:", error);
      showToast('error', 'Fallo de Descarga', 'No se pudo descargar de la nube: ' + error.message);
    } finally {
      setSyncLoading(false);
    }
  };

  const handlePush = async () => {
    if (!db || !firebaseConfig.syncKey) {
      showToast('error', 'Error', 'La base de datos no está inicializada o falta la clave.');
      return;
    }
    setSyncLoading(true);
    try {
      const now = Date.now();
      lastLocalUpdateRef.current = now;
      safeSetLocalStorage('aura-last-updated', now.toString());

      const docRef = doc(db, 'users', firebaseConfig.syncKey);
      await setDoc(docRef, buildSafeCloudPayload(now));
      const timeStr = new Date().toLocaleTimeString();
      setLastSyncTime(timeStr);
      showToast('success', 'Sincronizado', 'Datos subidos a la nube con éxito.');
    } catch (error) {
      console.error("Push error:", error);
      showToast('error', 'Fallo de Subida', 'No se pudo subir a la nube: ' + error.message);
    } finally {
      setSyncLoading(false);
    }
  };

  // Real-time Cloud Listener & Safe Auto-Pull on connect
  useEffect(() => {
    if (!db || !isSyncActive || !firebaseConfig.syncKey) return;

    const docRef = doc(db, 'users', firebaseConfig.syncKey);
    const unsubscribe = onSnapshot(docRef, (docSnap) => {
      // Ignore our own local pending write
      if (docSnap.metadata?.hasPendingWrites) return;

      if (docSnap.exists()) {
        const cloudData = docSnap.data();
        const cloudTimestamp = cloudData.lastUpdated || 0;
        const latestLocalTs = Math.max(
          lastLocalUpdateRef.current,
          parseInt(localStorage.getItem('aura-last-updated') || '0', 10)
        );
        lastLocalUpdateRef.current = latestLocalTs;

        // If cloud data is newer than what we currently have loaded, update state
        if (cloudTimestamp > latestLocalTs) {
          isRemoteUpdateRef.current = true;
          lastLocalUpdateRef.current = cloudTimestamp;
          safeSetLocalStorage('aura-last-updated', cloudTimestamp.toString());
          setAllStatesFromData(cloudData);
          setLastSyncTime(new Date().toLocaleTimeString());
          // Guard against isRemoteUpdateRef staying stuck true if state values were identical
          setTimeout(() => {
            isRemoteUpdateRef.current = false;
          }, 150);
        }
      }
    }, (error) => {
      console.error("Firestore real-time listener error:", error);
    });

    return () => unsubscribe();
  }, [db, isSyncActive, firebaseConfig.syncKey]);

  // Cross-tab & window-focus localStorage sync (so resetting water or closing nutrition balance reflects immediately across tabs)
  useEffect(() => {
    const syncFromStorageKey = (key, rawValue) => {
      if (rawValue === null || rawValue === undefined) return;
      try {
        if (key === 'aura-water') {
          const wt = Math.max(0, Math.round(safeNumber(rawValue, 0)));
          isRemoteUpdateRef.current = true;
          setRawWaterIntake(wt);
          setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
        } else if (key === 'aura-weight') {
          const w = safeNumber(rawValue, 92.0);
          if (w > 0) {
            isRemoteUpdateRef.current = true;
            setWeight(w);
            setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
          }
        } else if (key === 'aura-height') {
          const h = safeNumber(rawValue, 1.60);
          if (h > 0) {
            isRemoteUpdateRef.current = true;
            setHeight(h);
            setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
          }
        } else if (key === 'aura-nutrition-meals') {
          const parsed = JSON.parse(rawValue);
          if (Array.isArray(parsed)) {
            isRemoteUpdateRef.current = true;
            setNutritionMeals(sanitizeNutritionList(parsed));
            setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
          }
        } else if (key === 'aura-nutrition-logs') {
          const parsed = JSON.parse(rawValue);
          if (Array.isArray(parsed)) {
            isRemoteUpdateRef.current = true;
            setDailyNutritionLogs(sanitizeDailyNutritionLogList(parsed));
            setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
          }
        } else if (key === 'aura-nutrition-profile') {
          const parsed = JSON.parse(rawValue);
          if (parsed && typeof parsed === 'object') {
            isRemoteUpdateRef.current = true;
            setNutritionProfile(sanitizeNutritionProfile(parsed));
            setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
          }
        } else if (key === 'aura-schedule') {
          const parsed = JSON.parse(rawValue);
          if (Array.isArray(parsed)) {
            isRemoteUpdateRef.current = true;
            setSchedule(sanitizeScheduleList(parsed));
            setTimeout(() => { isRemoteUpdateRef.current = false; }, 100);
          }
        }
      } catch (err) {
        console.warn('Cross-tab storage sync parse error:', err);
      }
    };

    const handleStorageEvent = (e) => {
      if (!e || !e.key) return;
      if (e.key === 'aura-last-updated') {
        const ts = parseInt(e.newValue || '0', 10);
        if (ts > lastLocalUpdateRef.current) lastLocalUpdateRef.current = ts;
        return;
      }
      syncFromStorageKey(e.key, e.newValue);
    };

    const handleFocusSync = () => {
      try {
        const storedTs = parseInt(localStorage.getItem('aura-last-updated') || '0', 10);
        if (storedTs > lastLocalUpdateRef.current) {
          lastLocalUpdateRef.current = storedTs;
          syncFromStorageKey('aura-water', localStorage.getItem('aura-water'));
          syncFromStorageKey('aura-nutrition-meals', localStorage.getItem('aura-nutrition-meals'));
          syncFromStorageKey('aura-nutrition-logs', localStorage.getItem('aura-nutrition-logs'));
        }
      } catch (err) {
        console.warn('Focus sync error:', err);
      }
    };

    window.addEventListener('storage', handleStorageEvent);
    window.addEventListener('focus', handleFocusSync);
    return () => {
      window.removeEventListener('storage', handleStorageEvent);
      window.removeEventListener('focus', handleFocusSync);
    };
  }, []);

  // Debounced Auto-Sync on change (Protects against pushing unedited defaults)
  useEffect(() => {
    // Avoid auto-sync on initial component mount
    if (isInitialMountRef.current) {
      isInitialMountRef.current = false;
      return;
    }

    // Avoid pushing back data that was just downloaded from cloud
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }

    const now = Date.now();
    lastLocalUpdateRef.current = now;
    safeSetLocalStorage('aura-last-updated', now.toString());

    if (!db || !isSyncActive || !isAutoSyncEnabled || !firebaseConfig.syncKey) return;

    const handler = setTimeout(async () => {
      try {
        const docRef = doc(db, 'users', firebaseConfig.syncKey);
        await setDoc(docRef, buildSafeCloudPayload(now));
        setLastSyncTime(new Date().toLocaleTimeString());
      } catch (error) {
        console.error("Autosync write error:", error);
      }
    }, 400);

    return () => clearTimeout(handler);
  }, [
    weight,
    height,
    waterIntake,
    schedule,
    selfCareActivities,
    healthSymptoms,
    householdItems,
    experiences,
    wardrobe,
    customOutfits,
    customManuals,
    customTimers,
    nutritionMeals,
    nutritionProfile,
    dailyNutritionLogs,
    userOils,
    customBlends,
    petData,
    bagEssentials,
    geminiApiKey
  ]);

  // One-time cloud push when a schedule migration adds missing post-meal oral hygiene blocks
  useEffect(() => {
    if (!pendingMigrationPushRef.current) return;
    if (!db || !isSyncActive || !isAutoSyncEnabled || !firebaseConfig.syncKey) return;

    const handler = setTimeout(async () => {
      if (!pendingMigrationPushRef.current) return;
      pendingMigrationPushRef.current = false;
      try {
        const now = Date.now();
        lastLocalUpdateRef.current = now;
        safeSetLocalStorage('aura-last-updated', now.toString());
        const docRef = doc(db, 'users', firebaseConfig.syncKey);
        await setDoc(docRef, buildSafeCloudPayload(now));
        setLastSyncTime(new Date().toLocaleTimeString());
      } catch (error) {
        console.error('Migration autosync write error:', error);
      }
    }, 900);

    return () => clearTimeout(handler);
  }, [db, isSyncActive, isAutoSyncEnabled, firebaseConfig.syncKey, schedule]);

  // ==========================================
  // SYNC TO LOCAL STORAGE
  // ==========================================
  useEffect(() => {
    const safeW = safeNumber(weight, 92.0) > 0 ? safeNumber(weight, 92.0) : 92.0;
    safeSetLocalStorage('aura-weight', safeW.toString());
  }, [weight]);

  useEffect(() => {
    const safeH = safeNumber(height, 1.60) > 0 ? safeNumber(height, 1.60) : 1.60;
    safeSetLocalStorage('aura-height', safeH.toString());
  }, [height]);

  useEffect(() => {
    const safeWater = Math.max(0, Math.round(safeNumber(waterIntake, 0)));
    safeSetLocalStorage('aura-water', safeWater.toString());
  }, [waterIntake]);

  useEffect(() => {
    safeSetLocalStorage('aura-schedule', JSON.stringify(schedule));
  }, [schedule]);

  useEffect(() => {
    safeSetLocalStorage('aura-selfcare', JSON.stringify(selfCareActivities));
  }, [selfCareActivities]);

  useEffect(() => {
    safeSetLocalStorage('aura-household', JSON.stringify(householdItems));
  }, [householdItems]);

  useEffect(() => {
    safeSetLocalStorage('aura-experiences', JSON.stringify(experiences));
  }, [experiences]);

  useEffect(() => {
    safeSetLocalStorage('aura-wardrobe', JSON.stringify(wardrobe));
  }, [wardrobe]);

  useEffect(() => {
    safeSetLocalStorage('aura-outfits', JSON.stringify(customOutfits));
  }, [customOutfits]);

  useEffect(() => {
    safeSetLocalStorage('aura-manuals', JSON.stringify(customManuals));
  }, [customManuals]);

  useEffect(() => {
    safeSetLocalStorage('aura-timers', JSON.stringify(customTimers));
  }, [customTimers]);

  // ==========================================
  // TOAST FEEDBACK HANDLERS
  // ==========================================
  const showToast = (type, title, message) => {
    toastSeqRef.current += 1;
    const id = `${Date.now()}-${toastSeqRef.current}`;
    setToasts((prev) => [...prev, { id, type, title, message }]);
  };

  const handleCloseToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Water goal & percent for Sidebar Widget
  const safeWeightVal = safeNumber(weight, 92.0) > 0 ? safeNumber(weight, 92.0) : 92.0;
  const safeWaterVal = Math.max(0, Math.round(safeNumber(waterIntake, 0)));
  const waterGoal = Math.max(500, Math.round(safeWeightVal * 35));
  const waterPercent = Math.min(100, Math.max(0, Math.round((safeWaterVal / waterGoal) * 100)));

  // Breadcrumbs title mapper
  const moduleTitles = {
    schedule: 'Rutina Diaria & Cronograma',
    pet: 'Mascota & Cuidados Geriátricos 🐾',
    nutrition: 'Nutrición, Scanner Calórico IA & Control de Peso',
    aromatherapy: 'Aromaterapia & Boticario dōTERRA con IA',
    copilot: 'AURA Copilot & Conversor de Rutinas IA',
    health: 'Tracker de Dolor, Postura & Diagnóstico IA',
    comparator: 'Comparador de Precios & Alacena',
    experiences: 'Bitácora de Experiencias',
    wardrobe: 'Armario Virtual Geek Chic',
    manuals: 'Biblioteca de Estilo de Vida',
    timers: 'Temporizadores de Tratamientos',
    sync: 'Sincronización en la Nube'
  };

  // Menu items list
  const menuItems = [
    { id: 'schedule', label: 'Rutina Diaria', icon: <Calendar className="w-5 h-5" /> },
    { id: 'pet', label: 'Mascota & Cuidados', icon: <PawPrint className="w-5 h-5 text-[#e0a96d]" /> },
    { id: 'nutrition', label: 'Nutrición & Calorías IA', icon: <Utensils className="w-5 h-5 text-[#e0a96d]" /> },
    { id: 'aromatherapy', label: 'Aromaterapia & Boticario', icon: <Droplets className="w-5 h-5 text-[#e0a96d]" /> },
    { id: 'copilot', label: 'Chat Copilot IA', icon: <Bot className="w-5 h-5 text-[#e0a96d]" /> },
    { id: 'health', label: 'Dolor & Salud IA', icon: <HeartPulse className="w-5 h-5" /> },
    { id: 'comparator', label: 'Comparador de Precios', icon: <Tag className="w-5 h-5" /> },
    { id: 'experiences', label: 'Bitácora & Reviews', icon: <MapPin className="w-5 h-5" /> },
    { id: 'wardrobe', label: 'Armario Virtual', icon: <Shirt className="w-5 h-5" /> },
    { id: 'manuals', label: 'Manuales de Estilo', icon: <BookOpen className="w-5 h-5" /> },
    { id: 'timers', label: 'Temporizadores', icon: <Clock className="w-5 h-5" /> },
    { id: 'sync', label: 'Sincronizar Nube', icon: <Cloud className="w-5 h-5" /> },
  ];

  return (
    <div className="flex min-h-screen bg-[#0b0c10] text-slate-100 antialiased overflow-x-hidden font-sans">

      {/* SIDEBAR NAVIGATION */}
      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 bg-[#0b0c10]/80 z-30 lg:hidden backdrop-blur-sm transition-opacity"
        />
      )}

      <aside className={`
        fixed top-0 bottom-0 left-0 bg-[#11131a] border-r border-[#e0a96d]/15 z-40
        flex flex-col justify-between transition-all duration-300
        ${sidebarCollapsed ? 'w-20' : 'w-64'}
        ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>

        {/* Sidebar Header Brand */}
        <div>
          <div className="flex items-center justify-between p-5 border-b border-slate-800">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-9 h-9 rounded-lg bg-[#e0a96d]/10 border border-[#e0a96d]/30 flex items-center justify-center shrink-0">
                <span className="text-[#e0a96d] font-black text-lg font-outfit tracking-tighter">AN</span>
              </div>
              {!sidebarCollapsed && (
                <span className="font-outfit font-black text-md tracking-wider text-slate-100">
                  AURA <span className="text-[#e0a96d]">Nexus</span>
                </span>
              )}
            </div>

            {/* Mobile close menu */}
            <button
              onClick={() => setMobileOpen(false)}
              className="lg:hidden text-slate-400 hover:text-slate-200 cursor-pointer"
              aria-label="Cerrar menú lateral"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <nav className="p-3 space-y-1.5 mt-4">
            {menuItems.map((item) => {
              const isActive = activeModule === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveModule(item.id);
                    setMobileOpen(false);
                  }}
                  className={`
                    w-full flex items-center gap-3.5 py-3 px-4 rounded-xl text-sm font-semibold transition-all cursor-pointer group
                    ${isActive
                      ? 'bg-[#e0a96d]/15 text-[#e0a96d] border border-[#e0a96d]/20 font-bold'
                      : 'text-slate-400 hover:text-slate-200 hover:bg-[#171a24] border border-transparent'}
                  `}
                  aria-label={item.label}
                >
                  <span className={`shrink-0 transition-colors ${isActive ? 'text-[#e0a96d]' : 'text-slate-400 group-hover:text-slate-300'}`}>
                    {item.icon}
                  </span>
                  {(!sidebarCollapsed) && (
                    <span className="truncate">{item.label}</span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer & Interactive Water Widget */}
        <div className="p-4 border-t border-slate-800 space-y-4">

          {/* Hydration Sidebar Widget */}
          {!sidebarCollapsed && (
            <div className="p-3.5 bg-[#171a24] border border-[#e0a96d]/10 rounded-xl space-y-2">
              <div className="flex justify-between items-center text-[10px] font-bold text-slate-400">
                <span className="flex items-center gap-1 uppercase tracking-wider">
                  <Droplet className="w-3.5 h-3.5 text-[#e0a96d]" /> H₂O Hoy
                </span>
                <span className={safeWaterVal >= waterGoal ? 'text-emerald-400' : 'text-[#e0a96d]'}>
                  {safeWaterVal >= waterGoal ? '100% ✨' : `${waterPercent}%`}
                </span>
              </div>

              <div className="flex items-baseline justify-between">
                <span className="text-sm font-bold text-slate-200">{safeWaterVal} ml</span>
                <span className="text-[9px] text-slate-500 font-semibold">Meta: {waterGoal}ml</span>
              </div>

              {/* Mini progress bar */}
              <div className="w-full bg-[#0b0c10] h-1.5 rounded-full overflow-hidden border border-slate-900">
                <div
                  className={`${safeWaterVal >= waterGoal ? 'bg-emerald-400' : 'bg-[#e0a96d]'} h-full progress-bar-transition rounded-full`}
                  style={{ width: `${waterPercent}%` }}
                />
              </div>

              <div className="flex gap-1.5 pt-1">
                <button
                  onClick={() => {
                    setWaterIntake(safeWaterVal + 250);
                    showToast('info', 'Consumo de Agua', 'Consumo: +250 ml de agua');
                  }}
                  className="flex-1 bg-[#0b0c10] hover:bg-[#e0a96d]/5 border border-[#e0a96d]/15 text-[9px] font-bold py-1 px-1 rounded text-center transition-colors cursor-pointer text-slate-300"
                >
                  +250ml
                </button>
                <button
                  onClick={() => {
                    setWaterIntake(safeWaterVal + 500);
                    showToast('info', 'Consumo de Agua', 'Consumo: +500 ml de agua');
                  }}
                  className="flex-1 bg-[#0b0c10] hover:bg-[#e0a96d]/5 border border-[#e0a96d]/15 text-[9px] font-bold py-1 px-1 rounded text-center transition-colors cursor-pointer text-slate-300"
                >
                  +500ml
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWaterIntake(0);
                    showToast('warning', 'Agua Reiniciada', 'Se reinició el contador de agua a 0 ml.');
                  }}
                  className="bg-[#0b0c10] hover:bg-rose-500/10 border border-rose-500/20 hover:border-rose-500/40 text-rose-400 text-[9px] font-bold py-1 px-1.5 rounded flex items-center justify-center transition-colors cursor-pointer"
                  title="Reiniciar contador de agua a 0 ml"
                  aria-label="Reiniciar contador de agua"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {/* Collapse sidebar trigger */}
          <button
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="hidden lg:flex items-center justify-center w-full py-2 bg-[#171a24] hover:bg-[#e0a96d]/5 border border-slate-800 hover:border-[#e0a96d]/20 rounded-lg text-slate-400 hover:text-slate-200 transition-all cursor-pointer"
            aria-label={sidebarCollapsed ? 'Expandir barra' : 'Colapsar barra'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>
      </aside>

      {/* MAIN VIEWPORT BODY */}
      <main className={`
        flex-1 min-h-screen flex flex-col transition-all duration-300
        ${sidebarCollapsed ? 'lg:pl-20' : 'lg:pl-64'}
      `}>

        {/* HEADER */}
        <header className="bg-[#11131a] border-b border-[#e0a96d]/15 px-6 py-4 flex items-center justify-between shrink-0 sticky top-0 z-20">

          <div className="flex items-center gap-3">
            {/* Hamburger button for mobile */}
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden text-slate-300 hover:text-slate-100 p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
              aria-label="Abrir menú"
            >
              <Menu className="w-6 h-6" />
            </button>

            {/* Breadcrumb Module Title */}
            <div className="breadcrumbs">
              <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider block">AURA Nexus</span>
              <span className="text-base font-extrabold text-slate-100 font-outfit">
                {moduleTitles[activeModule]}
              </span>
            </div>
          </div>

          {/* Simulated widgets in Header */}
          <div className="flex items-center gap-4">

            {/* Weather Widget */}
            <div className="hidden sm:flex items-center gap-2 bg-[#171a24] border border-[#e0a96d]/10 px-3 py-1.5 rounded-xl text-xs">
              <CloudSun className="w-4 h-4 text-[#e0a96d] shrink-0" />
              <span className="text-slate-300 font-medium">Soleado, 24°C</span>
            </div>

            {/* Environment Widget */}
            <div className="hidden md:flex items-center gap-2 bg-[#171a24] border border-[#e0a96d]/10 px-3 py-1.5 rounded-xl text-xs">
              <Home className="w-4 h-4 text-[#e0a96d] shrink-0" />
              <span className="text-slate-300 font-medium">Home Office</span>
            </div>

            {/* Quick Exit / Bag Checklist Widget */}
            <button
              onClick={() => setShowBagModal(true)}
              className="flex items-center gap-2 bg-[#171a24] hover:bg-[#e0a96d]/10 border border-[#e0a96d]/25 px-3 py-1.5 rounded-xl text-xs text-slate-200 transition-all cursor-pointer font-semibold shadow-sm group"
              title="Checklist de Cosas para Salir de Casa"
            >
              <ShoppingBag className="w-4 h-4 text-[#e0a96d] group-hover:scale-110 transition-transform" />
              <span className="hidden sm:inline">Cosas para Salir</span>
              <span className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded border ${
                bagEssentials.filter(i => i.packed).length === bagEssentials.length && bagEssentials.length > 0
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                  : 'bg-[#e0a96d]/20 text-[#e0a96d] border-[#e0a96d]/30'
              }`}>
                {bagEssentials.filter(i => i.packed).length}/{bagEssentials.length}
              </span>
            </button>

            {/* User Profile Avatar */}
            <div className="flex items-center gap-2.5 pl-3 border-l border-slate-800">
              <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-[#e0a96d] to-[#f5d4af] text-[#0b0c10] font-bold text-xs flex items-center justify-center select-none shadow">
                AN
              </div>
              <div className="hidden xl:block text-left">
                <span className="text-xs font-semibold text-slate-200 block leading-tight">Arianna A.</span>
                <span className="text-[9px] text-slate-500 block">Lead Engineer</span>
              </div>
            </div>

          </div>
        </header>

        {/* PAGE CONTENT CONTAINER */}
        <div className="flex-1 p-6 max-w-7xl w-full mx-auto">
          {activeModule === 'schedule' && (
            <ErrorBoundary>
              <ScheduleModule
                weight={weight}
                setWeight={setWeight}
                height={height}
                setHeight={setHeight}
                waterIntake={waterIntake}
                setWaterIntake={setWaterIntake}
                schedule={schedule}
                setSchedule={setSchedule}
                householdItems={householdItems}
                setHouseholdItems={setHouseholdItems}
                selfCareActivities={selfCareActivities}
                setSelfCareActivities={setSelfCareActivities}
                bagEssentials={bagEssentials}
                setBagEssentials={setBagEssentials}
                showToast={showToast}
                setActiveModule={setActiveModule}
                onAskCopilotProduct={(promptText) => {
                  setCopilotInitialPrompt(promptText || '');
                  setActiveModule('copilot');
                }}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'pet' && (
            <ErrorBoundary>
              <PetCareModule
                petData={petData}
                setPetData={setPetData}
                householdItems={householdItems}
                setHouseholdItems={setHouseholdItems}
                showToast={showToast}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'nutrition' && (
            <ErrorBoundary>
              <NutritionModule
                nutritionMeals={nutritionMeals}
                setNutritionMeals={setNutritionMeals}
                nutritionProfile={nutritionProfile}
                setNutritionProfile={setNutritionProfile}
                dailyNutritionLogs={dailyNutritionLogs}
                setDailyNutritionLogs={setDailyNutritionLogs}
                weight={weight}
                setWeight={setWeight}
                height={height}
                waterIntake={waterIntake}
                setWaterIntake={setWaterIntake}
                schedule={schedule}
                geminiApiKey={geminiApiKey}
                showToast={showToast}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'aromatherapy' && (
            <ErrorBoundary>
              <AromatherapyModule
                userOils={userOils}
                setUserOils={setUserOils}
                customBlends={customBlends}
                setCustomBlends={setCustomBlends}
                geminiApiKey={geminiApiKey}
                showToast={showToast}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'copilot' && (
            <ErrorBoundary>
              <CopilotModule
                geminiApiKey={geminiApiKey}
                householdItems={householdItems}
                setHouseholdItems={setHouseholdItems}
                selfCareActivities={selfCareActivities}
                setSelfCareActivities={setSelfCareActivities}
                customTimers={customTimers}
                setCustomTimers={setCustomTimers}
                schedule={schedule}
                setSchedule={setSchedule}
                petData={petData}
                setPetData={setPetData}
                wardrobe={wardrobe}
                setWardrobe={setWardrobe}
                showToast={showToast}
                setActiveModule={setActiveModule}
                copilotInitialPrompt={copilotInitialPrompt}
                setCopilotInitialPrompt={setCopilotInitialPrompt}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'health' && (
            <ErrorBoundary>
              <HealthTrackerModule
                healthSymptoms={healthSymptoms}
                setHealthSymptoms={setHealthSymptoms}
                geminiApiKey={geminiApiKey}
                showToast={showToast}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'comparator' && (
            <ErrorBoundary>
              <PriceComparatorModule
                householdItems={householdItems}
                setHouseholdItems={setHouseholdItems}
                schedule={schedule}
                petData={petData}
                showToast={showToast}
                geminiApiKey={geminiApiKey}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'experiences' && (
            <ErrorBoundary>
              <ExperiencesModule
                experiences={experiences}
                setExperiences={setExperiences}
                showToast={showToast}
                geminiApiKey={geminiApiKey}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'wardrobe' && (
            <ErrorBoundary>
              <WardrobeModule
                wardrobe={wardrobe}
                setWardrobe={setWardrobe}
                customOutfits={customOutfits}
                setCustomOutfits={setCustomOutfits}
                showToast={showToast}
                geminiApiKey={geminiApiKey}
                setGeminiApiKey={setGeminiApiKey}
                setActiveModule={setActiveModule}
                setCopilotInitialPrompt={setCopilotInitialPrompt}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'manuals' && (
            <ErrorBoundary>
              <ManualsModule
                customManuals={customManuals}
                setCustomManuals={setCustomManuals}
                showToast={showToast}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'timers' && (
            <ErrorBoundary>
              <TimersModule
                customTimers={customTimers}
                setCustomTimers={setCustomTimers}
                showToast={showToast}
              />
            </ErrorBoundary>
          )}

          {activeModule === 'sync' && (
            <ErrorBoundary>
              <SyncModule
                firebaseConfig={firebaseConfig}
                setFirebaseConfig={setFirebaseConfig}
                isSyncActive={isSyncActive}
                setIsSyncActive={setIsSyncActive}
                onPull={handlePull}
                onPush={handlePush}
                showToast={showToast}
                syncLoading={syncLoading}
                lastSyncTime={lastSyncTime}
                isAutoSyncEnabled={isAutoSyncEnabled}
                setIsAutoSyncEnabled={setIsAutoSyncEnabled}
                geminiApiKey={geminiApiKey}
                setGeminiApiKey={setGeminiApiKey}
              />
            </ErrorBoundary>
          )}
        </div>

        {/* MODAL: QUICK BAG CHECKLIST */}
        {showBagModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#0b0c10]/85 backdrop-blur-md">
            <div className="w-full max-w-3xl rounded-3xl bg-[#171a24] border border-[#e0a96d]/30 p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#e0a96d]/15 border border-[#e0a96d]/30 flex items-center justify-center text-[#e0a96d]">
                    <ShoppingBag className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-100 font-outfit">
                      Cosas para Salir de Casa
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Checklist rápido antes de salir por la puerta.
                    </p>
                  </div>
                </div>

                <button
                  onClick={() => setShowBagModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg cursor-pointer transition-colors"
                  aria-label="Cerrar checklist"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <BagEssentialsChecklist
                bagEssentials={bagEssentials}
                setBagEssentials={setBagEssentials}
                showToast={showToast}
              />
            </div>
          </div>
        )}

        {/* TOAST SYSTEM */}
        <Toast toasts={toasts} onClose={handleCloseToast} />

        {/* FLOATING COPILOT LAUNCHER BUTTON */}
        {activeModule !== 'copilot' && (
          <button
            onClick={() => setActiveModule('copilot')}
            className="fixed bottom-6 right-6 z-30 p-3.5 bg-gradient-to-r from-[#e0a96d] to-[#b37d46] text-[#0b0c10] rounded-full shadow-2xl hover:scale-105 transition-all cursor-pointer flex items-center gap-2 group font-bold text-xs"
            title="Abrir AURA Copilot & Conversor de Rutinas IA"
          >
            <Sparkles className="w-5 h-5 animate-pulse" />
            <span className="hidden sm:inline font-outfit font-black">Copilot IA</span>
          </button>
        )}

      </main>

    </div>
  );
}
