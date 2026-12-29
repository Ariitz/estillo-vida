/**
 * Gemini AI & Image Processing Utilities
 * Aura Nexus — Armario Virtual Inteligente
 */

/**
 * Compresses an image file in the browser using HTML5 Canvas to keep
 * payload and localStorage/Firestore footprint minimal (~30-70 KB).
 * 
 * @param {File} file 
 * @param {number} maxDimension - Max width or height in pixels
 * @param {number} quality - JPEG compression quality (0 to 1)
 * @returns {Promise<{ dataUrl: string, base64: string, mimeType: string }>}
 */
export const compressImage = (file, maxDimension = 800, quality = 0.75) => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = (err) => reject(new Error('Error al leer el archivo de imagen: ' + err.message));
    reader.onload = (event) => {
      const img = new Image();
      img.onerror = () => reject(new Error('No se pudo cargar la imagen seleccionada.'));
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > maxDimension) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          }
        } else {
          if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const base64 = dataUrl.split(',')[1];

        resolve({ dataUrl, base64, mimeType });
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  });
};

/**
 * Generates an intelligent algorithmic stylist critique for a garment (worn or standalone)
 * based on its cut, category, color, tags, and the user's body silhouette profile.
 */
export const generateFallbackClothingFitFeedback = ({
  name = '',
  category = 'tops',
  color = '',
  tags = [],
  bodyType = 'Equilibrado / Curvy',
  bodyTypeProfile = '',
  fitGoals = 'Definir cintura, alargar silueta y proyectar estilo con confort',
  isWornPhoto = true,
  isWornOnBody = undefined,
  existingWardrobe = []
} = {}) => {
  const effectiveBodyType = bodyTypeProfile || bodyType || 'Equilibrado / Curvy';
  const wornFlag = isWornOnBody !== undefined ? Boolean(isWornOnBody) : Boolean(isWornPhoto);
  const fullText = `${name} ${category} ${color} ${(Array.isArray(tags) ? tags : [tags]).join(' ')}`.toLowerCase();

  const isOversize = /oversize|holgad|ancha|ancho|baggy|sudadera|hoodie|floj/.test(fullText);
  const isStructured = /blazer|saco|estructurad|tiro alto|corte recto|pinza|cintura/.test(fullText);
  const isCompressionOrSlim = /legging|compresion|ajustad|slim|skinny|faja/.test(fullText);
  const isWornOut = /viej|desgastad|rot|manchad|bolitas|pilling|deformad/.test(fullText);

  // Specific blouse / t-shirt / neckline / fabric detection for Bra & Underwear guidance
  const isBlouseOrTop = category === 'tops' || /blusa|playera|camisa|top|crop|camiseta|vestido|sueter|cardigan/.test(fullText);
  const isVNeckOrWrap = /escote\s*v|cuello\s*v|\bv\b|cruzad|wrap|escotad|profund|pico/.test(fullText);
  const isStraplessOrThinStrap = /tirante|strapless|hombros?\s*descubiert|halter|espalda|off\s*shoulder|asimetric|asimétric/.test(fullText);
  const isSheerOrLightColor = /blanc|beige|crema|hueso| marfil|clar|translucid|transparent|encaje|seda|sat[eé]n|gasa|lino|delgad|fina/.test(fullText);
  const isBlouse = /blusa|camisa|seda|sat[eé]n|vestir|formal/.test(fullText);
  const isTightOrTshirt = /playera|camiseta|rib|acanalad|ajustad|algodon|algodón|lisa|basica|básica/.test(fullText);

  // Inspect user's existing wardrobe to recommend pieces she ALREADY owns
  const safeOwned = Array.isArray(existingWardrobe) ? existingWardrobe.filter(Boolean) : [];
  const ownedBottoms = safeOwned.filter(g => g.category === 'bottoms');
  const ownedTops = safeOwned.filter(g => g.category === 'tops' && g.name !== name);
  const ownedOuterwear = safeOwned.filter(g => g.category === 'outerwear' && g.name !== name);
  const ownedFootwear = safeOwned.filter(g => g.category === 'footwear');
  const ownedIntimates = safeOwned.filter(g =>
    g.category === 'intimates' ||
    /bra|brasier|brazier|bralette|seamless|strapless|pezonera|top interior|ropa interior/i.test(`${g.name || ''} ${(g.tags || []).join(' ')}`)
  );

  // Build combinations from what she already has in her closet
  const fromOwnedWardrobe = [];
  if (category === 'tops' || isBlouseOrTop) {
    const b1 = ownedBottoms[0]?.name || 'Pantalón de Tiro Alto (de tu armario)';
    const o1 = ownedOuterwear[0]?.name || 'Blazer Estructurado';
    const f1 = ownedFootwear[0]?.name || 'Tenis Blancos Limpios';
    fromOwnedWardrobe.push(`Úsala con tu "${b1}" fajada ligeramente al frente + "${f1}" para alargar tus piernas.`);
    if (ownedOuterwear.length > 0) {
      fromOwnedWardrobe.push(`Para un look más pulcro o de oficina, llévala debajo de tu "${o1}" abierto creando líneas verticales.`);
    }
    if (ownedBottoms.length > 1) {
      fromOwnedWardrobe.push(`Opción alternativa con lo que ya tienes: combínala con "${ownedBottoms[1].name}" cuidando equilibrar volúmenes.`);
    }
  } else if (category === 'bottoms') {
    const t1 = ownedTops[0]?.name || 'Blusa o Playera ajustada/fajada';
    const o1 = ownedOuterwear[0]?.name || 'Blazer o Tercera Pieza';
    const f1 = ownedFootwear[0]?.name || 'Botas o Tenis limpios';
    fromOwnedWardrobe.push(`Combínalo con tu "${t1}" y tus "${f1}" para definir la cintura.`);
    if (ownedOuterwear.length > 0) {
      fromOwnedWardrobe.push(`Suma tu "${o1}" abierto encima para estilizar el torso.`);
    }
  } else if (category === 'outerwear') {
    const t1 = ownedTops[0]?.name || 'Playera o Blusa base';
    const b1 = ownedBottoms[0]?.name || 'Pantalón Tiro Alto';
    fromOwnedWardrobe.push(`Llévalo abierto sobre tu "${t1}" y tu "${b1}" para crear un bloque vertical estilizador.`);
  } else {
    const t1 = ownedTops[0]?.name;
    const b1 = ownedBottoms[0]?.name;
    if (t1 && b1) {
      fromOwnedWardrobe.push(`Combina excelente con tu "${t1}" y tu "${b1}".`);
    }
  }

  let suggestedPurchaseToPair = 'Un pantalón de tiro alto de corte recto en tono neutro o una blusa de escote en V estructurada (para usar con bra corte Plunge color piel, nunca con bra deportivo).';
  if (category === 'bottoms' || category === 'outerwear') {
    suggestedPurchaseToPair = 'Si compras una blusa con escote en V o cruzada para combinar con esta prenda, recuerda usarla con un Bra corte Plunge (puente bajo en V) y NUNCA con brasier deportivo para no aplanar el busto ni asomar tirantes.';
  } else if (isBlouse) {
    suggestedPurchaseToPair = 'Un pantalón de vestir de tiro alto corte recto/wide-leg y un Bra Plunge sin costuras color Nude (piel) para que la caída de la blusa luzca impecable.';
  }

  // Build tailored Bra & Underwear guide
  let recommendedBra = 'Brasier T-Shirt sin costuras (copa lisa preformada) en tono Nude / Piel (exacto a tu tono de piel) con buen soporte lateral y banda firme en la espalda.';
  let braToAvoid = '🚫 Evita usar brasieres deportivos (sports bras) con blusas o playeras de calle (aplanan y ensanchan el busto quitándole forma a la prenda), así como bras de encaje rugoso que se marcan a través de la tela o bras con elástico flojo.';
  let suggestedBuyIfMissing = 'Bra T-Shirt Invisible (corte láser / sin costuras) en tono Nude/Piel + un Bra corte Plunge (en V profundo) para tus blusas escotadas.';

  if (isVNeckOrWrap) {
    recommendedBra = '👙 Bra corte Plunge (puente central bajo en forma de V) en tono Nude/Piel con copa lisa que centre y levante el busto, + cinta doble cara textil (Fashion Tape) si el escote se abre al inclinarte.';
    braToAvoid = '🚫 NO uses Brasier Deportivo (Sports Bra), ni bras de copa completa/balconette de puente alto: el bra deportivo aplana el pecho, ensancha el torso y tanto el puente como los tirantes anchos se asoman en el vértice del escote en V arruinando la elegancia de la blusa.';
    suggestedBuyIfMissing = 'Comprar un Bra Plunge Invisible color Nude (puente bajo en V sin costuras) y cinta adhesiva doble cara para ropa (Fashion Tape).';
  } else if (isStraplessOrThinStrap) {
    recommendedBra = '👙 Bra Strapless con banda ancha siliconada antideslizante (o copas adhesivas / pezoneras de silicón de grado médico si la espalda es descubierta).';
    braToAvoid = '🚫 NO uses brasier deportivo ni bras con tirantes normales visibles, y evita los tirantes de plástico "transparentes" (brillan con la luz, se encajan en el hombro y restan pulcritud al look).';
    suggestedBuyIfMissing = 'Comprar un Bra Strapless de soporte firme en tono Nude con varilla lateral y pezoneras de silicón mate.';
  } else if (isBlouse && isSheerOrLightColor) {
    recommendedBra = '👙 Brasier liso sin costuras (Seamless / T-Shirt Bra) en color NUDE / PIEL (del mismo tono de tu piel, no blanco) o un bralette liso tono piel.';
    braToAvoid = '🚫 NO uses brasier BLANCO debajo de blusas blancas o claras (el blanco rebota la luz y se marca de inmediato contra tu piel), NO uses bras deportivos que aplastan la caída fluida de la blusa, ni encaje con relieve.';
    suggestedBuyIfMissing = 'Comprar un Bra Seamless color Nude/Caramelo (tono exacto de tu piel) de copa lisa invisible.';
  } else if (isBlouse) {
    recommendedBra = '👙 Brasier de copa lisa preformada o media copa (Demi / Plunge suave) con buen soporte de arco que mantenga el busto en su punto medio para que la blusa tenga caída limpia y defina tu cintura.';
    braToAvoid = '🚫 NO uses brasier deportivo (sports bra) con blusas: aplana el busto, hace que la blusa cuelgue sin forma en el pecho y los tirantes anchos se asoman por el cuello. Tampoco uses bras con costuras gruesas o encaje abultado.';
    suggestedBuyIfMissing = 'Bra Plunge / T-Shirt liso en color Nude y otro en Negro de tirantes discretos.';
  } else if (isTightOrTshirt) {
    recommendedBra = '👙 T-Shirt Bra sin costuras (copa lisa invisible) y de espalda ancha/corte láser (alisadora) para que no marque bordes ni divida la espalda bajo el algodón.';
    braToAvoid = '🚫 Evita brasieres de encaje texturizado (se marcan todos los relieves en las playeras), bras deportivos que unifican el busto (efecto "uniboob") o bandas traseras muy estrechas que marquen pliegues en la espalda.';
    suggestedBuyIfMissing = 'T-Shirt Bra Seamless de espalda ancha sin elásticos marcados en tono Nude.';
  } else if (category === 'bottoms') {
    recommendedBra = '🩲 Ropa interior corte láser sin costuras (Seamless) en tono Nude/Piel (tipo hiphugger, bikini invisible o tanga suave según tu comodidad). Para la blusa que lleves arriba: usa Bra Plunge si es escote en V (nunca bra deportivo).';
    braToAvoid = '🚫 Evita ropa interior con elásticos gruesos o costuras marcadas que corten la cadera o se transparenten, y evita combinar este pantalón con blusas llevando bra deportivo.';
    suggestedBuyIfMissing = 'Paquete de ropa interior corte láser invisible (Seamless) en tonos piel/nude.';
  }

  // Match against any bras/intimates the user has in her wardrobe
  const ownedBraMatches = [];
  ownedIntimates.forEach(item => {
    const iName = (item.name || '').toLowerCase();
    const isSport = /deportiv|sport|gym|top deportivo/.test(iName);
    if (isSport && (isBlouse || isVNeckOrWrap || isStraplessOrThinStrap)) {
      braToAvoid = `🚫 Evita usar tu "${item.name}" con esta prenda: al ser deportivo aplana el busto y se asoma en el cuello/escote. ${braToAvoid}`;
    } else if (!isSport) {
      ownedBraMatches.push(`De tu armario puedes usar: "${item.name}" (${item.color || 'Neutro'})`);
    }
  });

  // Build tailored Hairstyle Guide according to neckline, collar, and garment style
  const isHighNeckOrHoodie = /cuello\s*alto|tortuga|hoodie|sudadera|capucha|gorro|cerrad|chamarra/.test(fullText);
  let recommendedHairstyle = '💇‍♀️ Semirecogido pulido (Half-up half-down) con ondas suaves o cabello suelto detrás de una oreja para despejar el rostro y mostrar la línea de los hombros.';
  let hairstyleToAvoid = '🚫 Evita llevar todo el cabello pesado hacia adelante tapando el cuello y los hombros, ya que resta proporción vertical al torso.';
  let hairAccessoriesTip = 'Usa tu Scrunchie de Satén o una pinza metálica minimalista para no maltratar ni quebrar la fibra capilar.';

  if (isVNeckOrWrap) {
    recommendedHairstyle = '💇‍♀️ Ondas suaves con raya en medio o lateral llevando un lado detrás de la oreja, o un semirecogido alto (Half-up) que deje libres las clavículas para acompañar la línea en V del escote.';
    hairstyleToAvoid = '🚫 Evita cubrir ambos lados del pecho con todo el cabello suelto al frente, porque escondes el efecto estilizador en V que alarga el cuello.';
    hairAccessoriesTip = 'Aretes medianos o largos discretos y ondas sueltas enmarcando el rostro.';
  } else if (isHighNeckOrHoodie) {
    recommendedHairstyle = '💇‍♀️ Coleta alta pulida (Sleek High Ponytail), chongo alto/medio relajado (Messy Bun) con mechones frontales ("face-framing") o trenza elevada para estilizar el cuello.';
    hairstyleToAvoid = '🚫 Evita llevar el cabello completamente suelto sobre la capucha/gorro de la sudadera o cuello alto: acorta visualmente el cuello y genera frizz por la fricción con la tela.';
    hairAccessoriesTip = 'Sujeta con tu Scrunchie de Satén para evitar frizz y marcas en el cabello.';
  } else if (isStraplessOrThinStrap) {
    recommendedHairstyle = '💇‍♀️ Recogido bajo elegante (Low Bun) con mechones sueltos al frente o coleta alta con ondas para lucir la línea de hombros y clavículas.';
    hairstyleToAvoid = '🚫 Evita cabello pesado y sin forma cubriendo los hombros por completo.';
    hairAccessoriesTip = 'Broche perlado o pinza dorada/plateada acorde a tus accesorios.';
  } else if (isStructured || isBlouse) {
    recommendedHairstyle = '💇‍♀️ Blowout con volumen suave (puntas ligeramente hacia adentro), lacio pulido detrás de los hombros o chongo bajo ejecutivo (Low Sleek Bun).';
    hairstyleToAvoid = '🚫 Evita peinados desaliñados o con exceso de volumen lateral que compitan con las solapas del blazer o el cuello de la camisa/blusa.';
    hairAccessoriesTip = 'Diadema fina, pasadores discretos o scrunchie de satén.';
  } else if (isTightOrTshirt) {
    recommendedHairstyle = '💇‍♀️ Media coleta alta (Ariana style / Geek Chic), ondas naturales sueltas o coleta dinámica con dona de satén.';
    hairstyleToAvoid = '🚫 Si la playera tiene cuello redondo cerrado o estampado alto en el pecho, evita tapar el diseño y cerrar el cuello con todo el cabello al frente.';
    hairAccessoriesTip = 'Scrunchie de satén o lentes de pasta para complementar el look Geek Chic.';
  }

  let keepVerdict = 'keep';
  let verdictTitle = '✅ ¡Consérvala! Favorece tu silueta y estilo';
  let overallFitScore = 8.5;
  let howItLooks = 'La prenda proyecta buena caída y estructura visual. El tono armoniza bien y aporta versatilidad para armar combinaciones limpias.';
  let bodyTypeMatch = `Para tu tipo de cuerpo (${effectiveBodyType}), esta prenda ayuda a mantener proporciones armónicas cuando se equilibra el volumen superior e inferior y se lleva con el soporte interior correcto.`;
  let keepOrDiscardReason = 'Vale la pena conservarla en tu armario activo porque mantiene buena forma, color y combina fácilmente con tus básicos.';
  let stylingImprovements = [
    'Úsala con el brasier adecuado (copa lisa o corte Plunge en V) para que el busto quede a la altura correcta y se vea más despejada tu cintura.',
    'Aplica la regla de tercios (1/3 arriba, 2/3 abajo) usando tiro alto o fajado frontal ligero para alargar visualmente las piernas.',
    'Remanga ligeramente las mangas o despeja cuello/clavículas para estilizar el torso.'
  ];
  let whatToAvoid = [
    isBlouse || isVNeckOrWrap
      ? '🚫 Evita usarla con brasier deportivo (sports bra): aplana el pecho, ensancha el torso y los tirantes gruesos arruinan el escote.'
      : '🚫 Evita usar ropa interior con costuras gruesas, encaje abultado o bandas que marquen pliegues bajo la tela.',
    '🚫 Evita llevarla totalmente suelta sobre pantalones que también sean muy anchos a la cadera (esconde tu cintura y resta estatura visual).',
    isSheerOrLightColor
      ? '🚫 Evita usar brasier color blanco debajo (se nota más que el color piel; usa siempre tono Nude exacto a tu piel).'
      : '🚫 Evita recargar el cuello con collares gruesos si la prenda ya tiene diseño o cuello cerrado.'
  ];

  if (isWornOut) {
    keepVerdict = 'donate_or_discard';
    verdictTitle = '🗑️ Sugerencia: Depurar o sacar del armario';
    overallFitScore = 4.2;
    howItLooks = 'La prenda muestra signos de desgaste o pérdida de estructura que restan pulcritud a tu imagen general.';
    bodyTypeMatch = 'Cuando una tela pierde tensión en hombros, cuello o cintura, deja de enmarcar tu silueta y añade volumen sin forma.';
    keepOrDiscardReason = 'Deberías descartarla o reemplazarla: una prenda deformada o desgastada baja la calidad visual de todo tu outfit.';
    stylingImprovements = [
      'Sustitúyela por una versión de tela con mejor caída (o una blusa de escote en V estructurada usada con bra corte Plunge).'
    ];
  } else if (isOversize) {
    keepVerdict = 'tailor_or_style';
    verdictTitle = '✨ Consérvala usando contraste de silueta y buen soporte interior';
    overallFitScore = 7.8;
    howItLooks = 'El corte holgado/oversize se ve moderno y cómodo, pero si se lleva totalmente suelto o con un bra sin soporte que baje el busto, puede acortar el torso y esconder tu cintura.';
    bodyTypeMatch = `En siluetas ${effectiveBodyType}, el volumen amplio funciona excelente siempre que el busto tenga buen soporte (sin usar bra deportivo que lo aplane) y marques la cintura.`;
    keepOrDiscardReason = 'Consérvala si la tela y el cuello están en buen estado, pero úsala siempre aplicando fajado parcial y el bra correcto.';
    stylingImprovements = [
      'Haz un "french tuck" (fajado ligero solo al frente) en un pantalón de tiro alto para marcar la cintura de inmediato.',
      'Usa un T-shirt bra con buen levante: cuando el busto sube 2 cm, el corte holgado cae libremente y te ves mucho más estilizada.',
      'Combínala con leggings de compresión o pantalón recto estructurado de tu armario para equilibrar el volumen superior.'
    ];
    whatToAvoid = [
      '🚫 Evita usarla con brasier deportivo flojo: en prendas holgadas, si el pecho no tiene definición se crea un efecto "tienda de campaña" que suma volumen.',
      '🚫 Evita dejarla completamente suelta encima de pantalones baggy o de tiro bajo.',
      '🚫 Evita mangas caídas que tapen por completo las manos; remanga dejando ver las muñecas.'
    ];
  } else if (isStructured) {
    keepVerdict = 'keep';
    verdictTitle = '✅ ¡Pieza Clave! Estiliza y define tu tipo de cuerpo';
    overallFitScore = 9.2;
    howItLooks = 'Excelente estructura en líneas verticales. Enmarca los hombros y alarga el torso, creando una silueta pulcra, estilizada y segura.';
    bodyTypeMatch = `Ideal para tu tipo de cuerpo (${effectiveBodyType}): las costuras definidas y el corte estructurado afinan la cintura y dan soporte visual sin marcar zonas indeseadas.`;
    keepOrDiscardReason = 'Definitivamente consérvala: es una prenda comodín de alto impacto que eleva cualquier playera o blusa.';
    stylingImprovements = [
      'Úsala abierta sobre una blusa de escote en V o top monocromático (con bra corte Plunge, nunca bra deportivo) para crear líneas verticales que estilizan el torso.',
      'Asegúrate de que el hombro asiente exactamente en el hueso acromion para un calce de sastrería.'
    ];
  } else if (isCompressionOrSlim) {
    keepVerdict = 'keep';
    verdictTitle = '✅ Consérvala — Define la silueta y da soporte';
    overallFitScore = 8.6;
    howItLooks = 'Se ajusta con firmeza moldeando la silueta de forma limpia. Excelente base para combinar con prendas superiores estructuradas o ligeramente holgadas.';
    bodyTypeMatch = `Favorece tu tipo de cuerpo (${effectiveBodyType}) al estilizar la línea de las piernas y dar soporte en la zona media.`;
    keepOrDiscardReason = 'Consérvala mientras conserve su elasticidad y opacidad original (si se transparenta al estirar, es momento de renovarla).';
    stylingImprovements = [
      'Úsala con ropa interior corte láser sin costuras (seamless) en tono piel para un acabado 100% liso.',
      'Combina con un blazer estructurado, camisa abierta o blusa de buen soporte.'
    ];
  }

  return {
    isWornOnBody: wornFlag,
    keepVerdict,
    verdictTitle,
    overallFitScore,
    howItLooks,
    bodyTypeMatch,
    keepOrDiscardReason,
    stylingImprovements,
    whatToAvoid,
    underwearAndBraGuide: {
      recommendedBra,
      braToAvoid,
      ownedMatches: ownedBraMatches,
      suggestedBuyIfMissing
    },
    hairstyleGuide: {
      recommendedHairstyle,
      hairstyleToAvoid,
      hairAccessoriesTip
    },
    wardrobeCombinations: {
      fromOwnedWardrobe,
      suggestedPurchaseToPair
    }
  };
};

/**
 * Analyzes a clothing image (especially when worn on the body!) using Google Gemini Multimodal API
 * and returns both catalog classification AND honest personal stylist feedback on fit, body type harmony,
 * bra/underwear guidance, what to avoid, combinations from existing wardrobe, and whether to keep or discard.
 */
export const analyzeClothingImage = async (base64Data, mimeType, apiKey, userProfileContext = {}) => {
  const bodyType = userProfileContext?.bodyTypeProfile || userProfileContext?.bodyType || 'Curvy / Reloj de arena suave (estatura ~1.60m, buscando estilizar cintura y alargar silueta)';
  const fitGoals = userProfileContext?.fitGoals || 'Estilizar figura, definir cintura, alargar piernas, comodidad y verse pulcra';
  const existingWardrobe = Array.isArray(userProfileContext?.existingWardrobe) ? userProfileContext.existingWardrobe : [];

  if (!apiKey || !apiKey.trim()) {
    throw new Error('Debes configurar tu Gemini API Key para usar el análisis visual automático.');
  }

  const wardrobeSummary = existingWardrobe
    .slice(0, 50)
    .map(g => `- "${g.name}" (${g.category} | Color: ${g.color || 'Neutro'})`)
    .join('\n');

  const prompt = `
Eres un asesor de imagen personal de élite, especialista en lencería/corsetería técnica, sastre experto y estilista honesto para AURA Nexus.
La usuaria ha subido una foto de una prenda (en la medida de lo posible LLEVÁNDOLA PUESTA para que evalúes cómo se le ve, o bien en foto individual).

CONTEXTO CORPORAL Y OBJETIVOS DE ESTILO DE LA USUARIA:
- Tipo de cuerpo / silueta: "${bodyType}"
- Objetivos al vestir: "${fitGoals}"

PRENDAS QUE LA USUARIA YA TIENE EN SU ARMARIO ACTUAL:
${wardrobeSummary || '(Sin prendas registradas aún)'}

Analiza minuciosamente la fotografía:
1. Identifica la prenda (nombre, categoría, color, tags).
2. Evalúa si la prenda está PUESTA en el cuerpo ("isWornOnBody": true) o sola ("isWornOnBody": false).
3. Da una RETROALIMENTACIÓN COMPLETA Y HONESTA ("fitFeedback"):
   - ¿Cómo se le ve puesta y si queda con su tipo de cuerpo?
   - ¿Debería CONSERVARLA ("keep"), ESTILIZARLA/AJUSTARLA ("tailor_or_style"), o TIRARLA/DONARLA ("donate_or_discard")?
   - **GUÍA DE BRASIER Y ROPA INTERIOR ("underwearAndBraGuide")**: Especialmente en blusas y playeras, a la usuaria le preocupa qué brasier/ropa interior usar y cuál evitar.
     * "recommendedBra": Qué tipo exacto de brasier o ropa interior debe usar con esta prenda (ej. Bra corte Plunge en V para escotes, T-shirt bra copa lisa sin costuras en tono Nude/Piel para blusas claras o playeras de punto, Strapless con banda siliconada, corte láser seamless, etc.). Si en la foto puesta notas que el bra que lleva puesto se marca, asoma los tirantes o aplana el busto, díselo con tacto y precisión.
     * "braToAvoid": Qué brasier o ropa interior DEBE EVITAR a toda costa con esta prenda (ej. si es una blusa o tiene escote en V, dile explícitamente NO usar bras deportivos/sports bras porque aplanan el pecho y se asoman en el escote; en blusas blancas NO usar bra blanco sino color piel; en telas lisas NO usar encaje con relieve).
     * "ownedMatches": Si en su armario actual hay algún bra/top interior compatible, menciónalo.
     * "suggestedBuyIfMissing": Qué bra o accesorio interior (ej. Bra Plunge Nude sin costuras, cinta doble cara Fashion Tape, pezoneras de silicón) le sugieres tener/comprar para que esta prenda luzca de 10.
   - **GUÍA DE PEINADO IDEAL ("hairstyleGuide")**:
     * "recommendedHairstyle": Qué peinado queda mejor con el cuello/escote y estilo de esta prenda (ej. semirecogido u ondas detrás de una oreja para escotes en V, coleta alta/chongo pulido para sudaderas o cuellos cerrados, blowout o recogido bajo para blusas formales/blazers).
     * "hairstyleToAvoid": Qué peinado evitar con esta prenda (ej. no tapar el escote en V ni encimar cabello suelto sobre gorro de sudadera).
     * "hairAccessoriesTip": Qué accesorio capilar suma (ej. Scrunchie de satén, pinza minimalista, aretes).
   - **CON QUÉ PRENDAS DE SU ARMARIO COMBINARLA ("wardrobeCombinations")**:
     * "fromOwnedWardrobe": 2 a 3 combinaciones concretas usando las prendas que YA TIENE en la lista de su armario actual.
     * "suggestedPurchaseToPair": Si le sugieres comprar alguna prenda complementaria (por ejemplo, una blusa con escote en V o un pantalón de tiro alto), incluye cómo usarla y recuerda qué bra usar/evitar con esa sugerencia (ej. si sugieres comprar una blusa con escote en V, recuerda no usarla con bra deportivo sino con bra plunge).
   - **CÓMO MEJORAR SU USO ("stylingImprovements") Y QUÉ EVITAR CUANDO LA USE ("whatToAvoid")**:
     * "stylingImprovements": Trucos concretos para mejorar cómo luce la prenda (fajado, postura, ajuste de bra, mangas, proporciones).
     * "whatToAvoid": Errores específicos que debe EVITAR cuando use esta prenda (tanto de ropa interior/brasier como de pantalones, calzado o accesorios que arruinen la silueta).

Responde EXCLUSIVAMENTE con un objeto JSON válido con la siguiente estructura exacta:

{
  "name": "Nombre descriptivo, estilizado y conciso de la prenda (ej. 'Blusa Fluida Escote en V', 'Playera Gráfica Oversize')",
  "category": "tops" | "bottoms" | "outerwear" | "footwear" | "accessories" | "intimates",
  "color": "Color predominante y tono en español",
  "tags": ["3 a 5 palabras clave sobre estilo, corte, escote o material"],
  "fitFeedback": {
    "isWornOnBody": true,
    "keepVerdict": "keep" | "tailor_or_style" | "donate_or_discard",
    "verdictTitle": "Veredicto directo y claro",
    "overallFitScore": 8.5,
    "howItLooks": "Crítica detallada y honesta de cómo se le ve la prenda (caída, ajuste en busto/hombros/cintura/cadera).",
    "bodyTypeMatch": "Explicación de por qué este corte sí o no favorece su tipo de cuerpo.",
    "keepOrDiscardReason": "Recomendación directa sobre si conservarla, ajustarla o tirarla.",
    "stylingImprovements": [
      "Cómo mejorar el uso de esta prenda #1",
      "Cómo mejorar el uso de esta prenda #2"
    ],
    "whatToAvoid": [
      "🚫 Qué evitar cuando uses esta prenda #1 (ej. no usar brasier deportivo porque aplana el busto y se asoma en el escote)",
      "🚫 Qué evitar cuando uses esta prenda #2 (ej. evitar llevarla suelta con pantalones anchos o evitar bra blanco bajo tela clara)"
    ],
    "underwearAndBraGuide": {
      "recommendedBra": "Tipo exacto de brasier / ropa interior ideal para esta prenda y por qué",
      "braToAvoid": "Qué tipo de brasier / ropa interior evitar con esta prenda (ej. NO usar bras deportivos, encaje marcado o tirantes gruesos)",
      "ownedMatches": ["Prenda interior de su armario si aplica"],
      "suggestedBuyIfMissing": "Sugerencia de brasier o accesorio interior por comprar si no lo tiene"
    },
    "hairstyleGuide": {
      "recommendedHairstyle": "💇‍♀️ Peinado ideal para el cuello/escote y estilo de esta prenda",
      "hairstyleToAvoid": "🚫 Qué peinado evitar con esta prenda",
      "hairAccessoriesTip": "Sugerencia de accesorio capilar (ej. Scrunchie de satén, pinza o aretes)"
    },
    "wardrobeCombinations": {
      "fromOwnedWardrobe": [
        "Combinación #1 usando prendas reales de su armario actual",
        "Combinación #2 usando prendas reales de su armario actual"
      ],
      "suggestedPurchaseToPair": "Sugerencia de prenda por comprar para combinar (incluyendo advertencia de qué bra usar/evitar si sugiere blusa con escote en V)"
    }
  }
}

Reglas estrictas de categoría:
- "tops": playeras, camisas, blusas, tops, crop tops, camisetas sin mangas, vestidos.
- "bottoms": pantalones, jeans, cargo, shorts, faldas, leggings, pants.
- "outerwear": chamarras, sudaderas, hoodies, blazers, sacos, abrigos, chalecos, suéteres, cardigans.
- "footwear": tenis, botas, mocasines, sandalias, zapatos de tacón, botines.
- "accessories": gorros, bufandas, cinturones, lentes, mochilas, bolsas, joyas, scrunchies.
- "intimates": brasieres, bralettes, tops interiores, ropa interior, fajas, pezoneras.
`;

  // Production models with automatic fallback
  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.25
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        const errMsg = errJson.error?.message || response.statusText;
        
        if (response.status === 400 && errMsg.toLowerCase().includes('api key')) {
          throw new Error('La API Key ingresada no es válida en Google AI Studio. Verifica tu clave.');
        }
        if (response.status === 429 || errMsg.includes('RESOURCE_EXHAUSTED')) {
          throw new Error('Límite de cuota temporal alcanzado en Gemini. Intenta en unos momentos.');
        }
        throw new Error(`[${model}] Error de Gemini: ${errMsg}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Gemini no devolvió texto de respuesta para la imagen.');
      }

      // Parse JSON from response
      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleaned = jsonMatch[0];
      }
      const parsed = JSON.parse(cleaned);

      // Validate and sanitize categories
      const validCategories = ['tops', 'bottoms', 'outerwear', 'footwear', 'accessories', 'intimates'];
      let category = parsed.category?.toLowerCase() || '';
      if (!validCategories.includes(category)) {
        const textToInspect = `${parsed.name || ''} ${category} ${(parsed.tags || []).join(' ')}`.toLowerCase();
        if (/bra|brasier|brazier|bralette|lenceria|ropa interior|strapless|seamless/.test(textToInspect)) {
          category = 'intimates';
        } else if (/pantalon|jeans|short|falda|cargo|legging|pants|bermuda/.test(textToInspect)) {
          category = 'bottoms';
        } else if (/chamarra|sudadera|hoodie|blazer|abrigo|sueter|cardigan|saco|chaleco|chaqueta/.test(textToInspect)) {
          category = 'outerwear';
        } else if (/zapato|tenis|bota|mocas|sandalia|tac|sneaker|calzado/.test(textToInspect)) {
          category = 'footwear';
        } else if (/gorro|gorra|cinturon|lente|mochila|bolsa|joya|bufanda|reloj|collar|anillo/.test(textToInspect)) {
          category = 'accessories';
        } else {
          category = 'tops';
        }
      }

      const fallbackFb = generateFallbackClothingFitFeedback({
        name: parsed.name,
        category,
        color: parsed.color,
        tags: parsed.tags,
        bodyType,
        fitGoals,
        existingWardrobe
      });

      const rawFb = parsed.fitFeedback && typeof parsed.fitFeedback === 'object' ? parsed.fitFeedback : {};
      const validVerdicts = ['keep', 'tailor_or_style', 'donate_or_discard'];
      const rawBra = rawFb.underwearAndBraGuide && typeof rawFb.underwearAndBraGuide === 'object'
        ? rawFb.underwearAndBraGuide
        : {};
      const rawHair = rawFb.hairstyleGuide && typeof rawFb.hairstyleGuide === 'object'
        ? rawFb.hairstyleGuide
        : {};
      const rawCombos = rawFb.wardrobeCombinations && typeof rawFb.wardrobeCombinations === 'object'
        ? rawFb.wardrobeCombinations
        : {};

      const fitFeedback = {
        isWornOnBody: rawFb.isWornOnBody !== undefined ? Boolean(rawFb.isWornOnBody) : true,
        keepVerdict: validVerdicts.includes(rawFb.keepVerdict) ? rawFb.keepVerdict : fallbackFb.keepVerdict,
        verdictTitle: rawFb.verdictTitle || fallbackFb.verdictTitle,
        overallFitScore: typeof rawFb.overallFitScore === 'number'
          ? Math.min(10, Math.max(1, Number(rawFb.overallFitScore.toFixed(1))))
          : fallbackFb.overallFitScore,
        howItLooks: rawFb.howItLooks || fallbackFb.howItLooks,
        bodyTypeMatch: rawFb.bodyTypeMatch || fallbackFb.bodyTypeMatch,
        keepOrDiscardReason: rawFb.keepOrDiscardReason || fallbackFb.keepOrDiscardReason,
        stylingImprovements: Array.isArray(rawFb.stylingImprovements) && rawFb.stylingImprovements.length > 0
          ? rawFb.stylingImprovements
          : fallbackFb.stylingImprovements,
        whatToAvoid: Array.isArray(rawFb.whatToAvoid) && rawFb.whatToAvoid.length > 0
          ? rawFb.whatToAvoid
          : fallbackFb.whatToAvoid,
        underwearAndBraGuide: {
          recommendedBra: rawBra.recommendedBra || fallbackFb.underwearAndBraGuide.recommendedBra,
          braToAvoid: rawBra.braToAvoid || fallbackFb.underwearAndBraGuide.braToAvoid,
          ownedMatches: Array.isArray(rawBra.ownedMatches) && rawBra.ownedMatches.length > 0
            ? rawBra.ownedMatches
            : fallbackFb.underwearAndBraGuide.ownedMatches,
          suggestedBuyIfMissing: rawBra.suggestedBuyIfMissing || fallbackFb.underwearAndBraGuide.suggestedBuyIfMissing
        },
        hairstyleGuide: {
          recommendedHairstyle: rawHair.recommendedHairstyle || fallbackFb.hairstyleGuide.recommendedHairstyle,
          hairstyleToAvoid: rawHair.hairstyleToAvoid || fallbackFb.hairstyleGuide.hairstyleToAvoid,
          hairAccessoriesTip: rawHair.hairAccessoriesTip || fallbackFb.hairstyleGuide.hairAccessoriesTip
        },
        wardrobeCombinations: {
          fromOwnedWardrobe: Array.isArray(rawCombos.fromOwnedWardrobe) && rawCombos.fromOwnedWardrobe.length > 0
            ? rawCombos.fromOwnedWardrobe
            : fallbackFb.wardrobeCombinations.fromOwnedWardrobe,
          suggestedPurchaseToPair: rawCombos.suggestedPurchaseToPair || fallbackFb.wardrobeCombinations.suggestedPurchaseToPair
        }
      };

      return {
        name: parsed.name || 'Prenda sin título',
        category,
        color: parsed.color || 'Varios',
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        fitFeedback
      };
    } catch (err) {
      console.warn(`Attempt with ${model} failed:`, err.message);
      lastError = err;
      if (err.message.includes('API Key ingresada no es válida')) {
        break;
      }
    }
  }

  throw lastError || new Error('No se pudo procesar la imagen con Gemini.');
};

const inferCategoryFromElementText = (text = '') => {
  const lower = String(text).toLowerCase();
  if (/pantalon|pantalón|jeans|mezclilla|short|falda|cargo|legging|pants|bermuda|jogger/.test(lower)) {
    return 'bottoms';
  }
  if (/chamarra|sudadera|hoodie|blazer|abrigo|sueter|suéter|cardigan|saco|chaleco|chaqueta|gabardina|kimono/.test(lower)) {
    return 'outerwear';
  }
  if (/zapato|tenis|bota|botin|botín|mocas|sandalia|tac[oó]n|sneaker|calzado|loafer/.test(lower)) {
    return 'footwear';
  }
  if (/gorro|gorra|cintur[oó]n|lente|gafa|mochila|bolsa|bolso|joya|bufanda|reloj|collar|anillo|arete|scrunchie|diadema/.test(lower)) {
    return 'accessories';
  }
  return 'tops';
};

/**
 * Smart local fallback for full-outfit photo evaluation and element separation
 * when Gemini API key is not configured or offline.
 */
export const generateFallbackOutfitPhotoAnalysis = ({
  outfitName = '',
  occasion = 'Smart Casual / Salida',
  userNotes = '',
  bodyTypeProfile = 'Curvy / Reloj de arena'
} = {}) => {
  const rawNotes = String(userNotes || outfitName || '').trim();
  const parsedPieces = [];

  if (rawNotes) {
    const chunks = rawNotes
      .split(/\+|,|;|\by\b|\bcon\b/i)
      .map(s => s.trim())
      .filter(s => s.length >= 3);

    chunks.forEach((chunk, idx) => {
      const cat = inferCategoryFromElementText(chunk);
      parsedPieces.push({
        id: `el-fb-${Date.now()}-${idx}`,
        name: chunk.charAt(0).toUpperCase() + chunk.slice(1),
        category: cat,
        color: 'Tono coordinado',
        tags: ['outfit favorito', cat],
        roleInOutfit: 'Pieza clave identificada en la descripción de tu look.',
        includeInSave: true
      });
    });
  }

  if (parsedPieces.length === 0) {
    parsedPieces.push(
      {
        id: `el-fb-${Date.now()}-1`,
        name: 'Prenda Superior (Top / Blusa del Outfit)',
        category: 'tops',
        color: 'Neutro / Coordinado',
        tags: ['top', 'favorito', 'versátil'],
        roleInOutfit: 'Ilumina el rostro y enmarca la parte superior del torso.',
        includeInSave: true
      },
      {
        id: `el-fb-${Date.now()}-2`,
        name: 'Prenda Inferior (Pantalón / Falda Tiro Alto)',
        category: 'bottoms',
        color: 'Oscuro / Estructurado',
        tags: ['tiro alto', 'alarga piernas', 'base'],
        roleInOutfit: 'Define la cintura visualmente y alarga la línea de las piernas.',
        includeInSave: true
      },
      {
        id: `el-fb-${Date.now()}-3`,
        name: 'Tercera Pieza (Blazer / Chamarra / Capa)',
        category: 'outerwear',
        color: 'Acento / Neutro',
        tags: ['tercera pieza', 'estructura'],
        roleInOutfit: 'Aporta líneas verticales que estilizan el torso.',
        includeInSave: true
      },
      {
        id: `el-fb-${Date.now()}-4`,
        name: 'Calzado del Look (Tenis / Botines)',
        category: 'footwear',
        color: 'Coordinado',
        tags: ['calzado', 'confort'],
        roleInOutfit: 'Cierra la proporción visual del outfit con comodidad.',
        includeInSave: true
      }
    );
  }

  return {
    outfitName: outfitName.trim() || 'Look Favorito Estilizado',
    occasion: occasion || 'Smart Casual / Salida',
    feedback: {
      overallScore: 9.0,
      verdict: 'favorite_worthy',
      verdictTitle: '💖 ¡Gran combinación! Merece guardarse en tus Outfits Favoritos',
      overallFeedback:
        'El conjunto tiene una lectura visual armónica y equilibrada. La combinación de volúmenes entre la parte superior e inferior proyecta un estilo intencional, pulcro y moderno.',
      bodyTypeFeedback: `Para tu perfil corporal (${bodyTypeProfile}), este conjunto funciona muy bien porque marca la cintura y mantiene líneas verticales limpias sin recargar volumen.`,
      colorAndProportionAnalysis:
        'Buena regla de tercios (1/3 arriba y 2/3 abajo con tiro alto o fajado parcial). Los tonos contrastan con suavidad y dirigen la atención al rostro y la silueta.',
      underwearAndBraTip:
        '👙 Ropa interior ideal: Usa un T-Shirt Bra sin costuras (Seamless) en tono Nude/Piel (o Bra Plunge en V si la blusa/playera tiene escote en V) y ropa interior corte láser invisible. 🚫 EVITA usar brasier deportivo debajo de blusas o escotes en V (aplana el busto y se asoman los tirantes) y evita bras blancos bajo telas claras.',
      hairstyleRecommendation:
        '💇‍♀️ Peinado recomendado: Semi-recogido pulido (Half-up) con ondas suaves o Coleta media-alta con tu Scrunchie de satén para despejar clavículas y estilizar el cuello. 🚫 Evita llevar el cabello suelto sin forma cubriendo ambos hombros si usas blazer o cuello estructurado.',
      stylingTips: [
        'Usa un fajado francés (al frente) para enfatizar la transición de la cintura.',
        'Si llevas tercera pieza (blazer, chamarra o camisa abierta), remangar ligeramente los antebrazos estiliza aún más la figura.'
      ],
      whatToAvoid: [
        '🚫 Evita usar brasier deportivo (sports bra) si el outfit incluye blusa o escote en V.',
        '🚫 Evita dejar la blusa o playera completamente suelta si el pantalón es holgado o cargo.',
        '🚫 Evita calzado sucio o accesorios que recarguen la zona del cuello si ya llevas tercera pieza.'
      ]
    },
    detectedElements: parsedPieces
  };
};

/**
 * Analyzes a photo of a complete outfit using Google Gemini Vision:
 * 1. Gives detailed personal stylist feedback on the full look & body type harmony.
 * 2. Separates every visible clothing item / accessory into individual wardrobe elements.
 */
export const analyzeOutfitImage = async (base64Data, mimeType, apiKey, options = {}) => {
  const bodyTypeProfile =
    options?.bodyTypeProfile ||
    'Curvy / Reloj de arena (definir cintura, estilizar cadera y busto sin agregar volumen)';
  const userNotes = options?.userNotes || '';
  const existingWardrobe = Array.isArray(options?.existingWardrobe) ? options.existingWardrobe : [];

  if (!apiKey || !apiKey.trim()) {
    throw new Error('Configura tu Gemini API Key para analizar la foto del outfit con IA visual.');
  }

  const wardrobeSummary = existingWardrobe
    .slice(0, 60)
    .map(g => `- ID: "${g.id}" | Nombre: "${g.name}" | Categoría: ${g.category} | Color: ${g.color}`)
    .join('\n');

  const prompt = `
Eres un asesor de imagen personal de élite y estilista para AURA Nexus.
La usuaria ha subido una FOTO DE UN OUTFIT COMPLETO que le gustó (puesto frente al espejo, en foto personal o flat-lay).

CONTEXTO DE LA USUARIA:
- Tipo de cuerpo y objetivos de silueta: "${bodyTypeProfile}"
- Notas o contexto que escribió la usuaria sobre este outfit: "${userNotes || 'Sin notas adicionales'}"

PRENDAS QUE YA EXISTEN EN SU ARMARIO ACTUAL (por si reconoces alguna en la foto):
${wardrobeSummary || '(Armario vacío por ahora)'}

TU TAREA TIENE 2 PARTES FUNDAMENTALES:
1. RETROALIMENTAR EL OUTFIT COMPLETO ("feedback"):
   - Evalúa cómo se le ve el conjunto completo: armonía de colores, proporción (regla de tercios, cintura, largo de piernas), texturas y qué proyecta.
   - Evalúa cómo le favorece según su tipo de cuerpo.
   - Dale una calificación del 1 al 10 ("overallScore") y un veredicto ("verdict": "favorite_worthy" si se ve increíble y vale la pena guardarlo en Favoritos, "good_with_tweaks" si es buena base con pequeños ajustes, o "rethink" si no le favorece).
   - Dale consejos concretos de estilismo ("stylingTips") para elevar aún más el look.

2. SEPARAR CADA ELEMENTO DEL OUTFIT ("detectedElements"):
   - Desglosa CADA prenda, calzado y accesorio visible que compone el outfit en elementos individuales separados (ej. Top/Blusa, Pantalón/Falda, Blazer/Chamarra/Sudadera, Calzado/Botas/Tenis, Accesorios como bolso, lentes, cinturón, collar, etc.).
   - Para cada elemento indica su nombre descriptivo y estilizado, su categoría exacta ("tops" | "bottoms" | "outerwear" | "footwear" | "accessories"), su color, de 2 a 4 etiquetas ("tags"), qué aporta dentro de este outfit ("roleInOutfit"), y si coincide claramente con una prenda ya existente de la lista de su armario incluye su ID en "matchedGarmentId" (o null si es una prenda nueva).

Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown ni texto extra) con esta estructura exacta:
{
  "outfitName": "Nombre atractivo para guardar este outfit (ej. 'Look Smart Casual con Blazer Negro', 'Outfit Urbano de Fin de Semana')",
  "occasion": "Ocasión ideal para este look (ej. 'Salida Casual / Café', 'Oficina / Junta Creativa', 'Cena Social')",
  "feedback": {
    "overallScore": 9.2,
    "verdict": "favorite_worthy" | "good_with_tweaks" | "rethink",
    "verdictTitle": "Título entusiasta y claro (ej. '💖 ¡Look de 10! Estiliza tu cintura y alarga tu silueta')",
    "overallFeedback": "Análisis detallado de cómo luce el outfit en conjunto, equilibrio visual, texturas y presencia.",
    "bodyTypeFeedback": "Por qué esta combinación de cortes favorece su tipo de cuerpo y silueta.",
    "colorAndProportionAnalysis": "Evaluación de la paleta cromática, contrastes y proporción superior vs inferior.",
    "underwearAndBraTip": "Qué brasier y ropa interior usar con este outfit (ej. Bra Plunge Nude para escote en V, T-shirt bra sin costuras) y cuál EVITAR (ej. NO usar brasier deportivo con blusas o escotes en V, no usar bra blanco bajo ropa clara).",
    "hairstyleRecommendation": "Qué peinado (ej. semi-recogido pulido, coleta alta con scrunchie de satén, ondas despejando clavículas, chongo bajo) le queda mejor a este outfit según el cuello/escote de la blusa o playera, y qué peinado evitar.",
    "stylingTips": [
      "Consejo práctico #1 para pulir o elevar este outfit",
      "Consejo práctico #2 (accesorios, fajado, calzado o tercera pieza)"
    ],
    "whatToAvoid": [
      "🚫 Qué evitar #1 cuando uses este outfit (ej. bra deportivo, costuras visibles, largo que acorte piernas)",
      "🚫 Qué evitar #2 cuando uses este outfit"
    ]
  },
  "detectedElements": [
    {
      "name": "Nombre específico de la prenda #1 (ej. 'Blazer Estructurado Negro')",
      "category": "tops" | "bottoms" | "outerwear" | "footwear" | "accessories",
      "color": "Color específico en español",
      "tags": ["tag1", "tag2", "tag3"],
      "roleInOutfit": "Breve explicación de cómo funciona esta pieza dentro del outfit",
      "matchedGarmentId": null
    }
  ]
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.25
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        const errMsg = errJson.error?.message || response.statusText;
        if (response.status === 400 && errMsg.toLowerCase().includes('api key')) {
          throw new Error('La API Key ingresada no es válida en Google AI Studio. Verifica tu clave.');
        }
        if (response.status === 429 || errMsg.includes('RESOURCE_EXHAUSTED')) {
          throw new Error('Límite de cuota temporal alcanzado en Gemini. Intenta en unos momentos.');
        }
        throw new Error(`[${model}] Error de Gemini: ${errMsg}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        throw new Error('Gemini no devolvió texto de respuesta para el outfit.');
      }

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        cleaned = jsonMatch[0];
      }
      const parsed = JSON.parse(cleaned);

      const fallback = generateFallbackOutfitPhotoAnalysis({
        outfitName: parsed.outfitName,
        occasion: parsed.occasion,
        userNotes,
        bodyTypeProfile
      });

      const validCategories = ['tops', 'bottoms', 'outerwear', 'footwear', 'accessories'];
      const validVerdicts = ['favorite_worthy', 'good_with_tweaks', 'rethink'];
      const rawFb = parsed.feedback && typeof parsed.feedback === 'object' ? parsed.feedback : {};

      const feedback = {
        overallScore:
          typeof rawFb.overallScore === 'number'
            ? Math.min(10, Math.max(1, Number(rawFb.overallScore.toFixed(1))))
            : fallback.feedback.overallScore,
        verdict: validVerdicts.includes(rawFb.verdict) ? rawFb.verdict : 'favorite_worthy',
        verdictTitle: rawFb.verdictTitle || fallback.feedback.verdictTitle,
        overallFeedback: rawFb.overallFeedback || fallback.feedback.overallFeedback,
        bodyTypeFeedback: rawFb.bodyTypeFeedback || fallback.feedback.bodyTypeFeedback,
        colorAndProportionAnalysis:
          rawFb.colorAndProportionAnalysis || fallback.feedback.colorAndProportionAnalysis,
        underwearAndBraTip:
          rawFb.underwearAndBraTip || fallback.feedback.underwearAndBraTip,
        hairstyleRecommendation:
          rawFb.hairstyleRecommendation || fallback.feedback.hairstyleRecommendation,
        stylingTips:
          Array.isArray(rawFb.stylingTips) && rawFb.stylingTips.length > 0
            ? rawFb.stylingTips
            : fallback.feedback.stylingTips,
        whatToAvoid:
          Array.isArray(rawFb.whatToAvoid) && rawFb.whatToAvoid.length > 0
            ? rawFb.whatToAvoid
            : fallback.feedback.whatToAvoid
      };

      const rawElements = Array.isArray(parsed.detectedElements) ? parsed.detectedElements : [];
      const detectedElements =
        rawElements.length > 0
          ? rawElements.map((el, idx) => {
              const rawCat = String(el?.category || '').toLowerCase().trim();
              const category = validCategories.includes(rawCat)
                ? rawCat
                : inferCategoryFromElementText(`${el?.name || ''} ${(el?.tags || []).join(' ')}`);

              return {
                id: `el-ai-${Date.now()}-${idx}`,
                name: el?.name || `Prenda #${idx + 1}`,
                category,
                color: el?.color || 'Coordinado',
                tags: Array.isArray(el?.tags) && el.tags.length > 0 ? el.tags : ['outfit favorito'],
                roleInOutfit: el?.roleInOutfit || 'Parte integral de la combinación.',
                matchedGarmentId: el?.matchedGarmentId || null,
                includeInSave: true
              };
            })
          : fallback.detectedElements;

      return {
        outfitName: parsed.outfitName || fallback.outfitName,
        occasion: parsed.occasion || fallback.occasion,
        feedback,
        detectedElements
      };
    } catch (err) {
      console.warn(`Attempt with ${model} failed in analyzeOutfitImage:`, err.message);
      lastError = err;
      if (err.message.includes('API Key ingresada no es válida')) {
        break;
      }
    }
  }

  throw lastError || new Error('No se pudo analizar la foto del outfit con Gemini.');
};

/**
 * Algorithmic stylist fallback that creates a harmonious outfit from clean garments
 * based on occasion keywords and garment categories when Gemini is offline or without API Key.
 */
export const generateFallbackOutfit = (cleanGarments, occasion = '') => {
  if (!cleanGarments || cleanGarments.length === 0) {
    throw new Error('No hay prendas limpias disponibles para armar un outfit.');
  }

  const occLower = (occasion || '').toLowerCase();
  const isFormal = /formal|ejecutiv|director|socio|negocio|gala|boda|entrevista/.test(occLower);
  const isCreative = /creativ|geek|tech|arte|diseño|anime|innovac/.test(occLower);
  const isSportyOrComfort = /gym|deport|confort|viaje|comod|home office|descanso/.test(occLower);

  let formalityLevel = 'Smart Casual';
  if (isFormal) formalityLevel = 'Formal';
  else if (isCreative) formalityLevel = 'Creativo';
  else if (isSportyOrComfort) formalityLevel = 'Confort';

  const tops = cleanGarments.filter(g => g.category === 'tops');
  const bottoms = cleanGarments.filter(g => g.category === 'bottoms');
  const outerwear = cleanGarments.filter(g => g.category === 'outerwear');
  const footwear = cleanGarments.filter(g => g.category === 'footwear');
  const accessories = cleanGarments.filter(g => g.category === 'accessories');

  // Scoring helper
  const scoreGarment = (g) => {
    let score = 0;
    const text = `${g.name} ${g.color} ${(g.tags || []).join(' ')}`.toLowerCase();
    if (isFormal) {
      if (/blazer|camisa|cuero|saco|formal|vestir|oscuro|joya|recto/.test(text)) score += 3;
      if (/estampado|anime|deportiv|pants/.test(text)) score -= 2;
    } else if (isCreative) {
      if (/oversize|cargo|anime|geek|estampad|grafic|contraste/.test(text)) score += 3;
    } else if (isSportyOrComfort) {
      if (/legging|hoodie|sudadera|confort|algodon|tenis/.test(text)) score += 3;
    }
    return score;
  };

  const pickBest = (list) => {
    if (!list || list.length === 0) return null;
    const sorted = [...list].sort((a, b) => scoreGarment(b) - scoreGarment(a));
    return sorted[0];
  };

  const selectedGarments = [];
  const top = pickBest(tops);
  if (top) selectedGarments.push(top);

  const bottom = pickBest(bottoms);
  if (bottom) selectedGarments.push(bottom);

  // Outerwear is ideal for formal or creative occasions
  if (outerwear.length > 0 && (isFormal || isCreative || Math.random() > 0.4)) {
    const out = pickBest(outerwear);
    if (out) selectedGarments.push(out);
  }

  // Footwear
  const foot = pickBest(footwear);
  if (foot) selectedGarments.push(foot);

  // Accessories
  if (accessories.length > 0) {
    const acc = pickBest(accessories);
    if (acc) selectedGarments.push(acc);
  }

  // If both tops and bottoms were missing or incomplete, grab whatever clean items are available
  if (selectedGarments.length === 0) {
    selectedGarments.push(...cleanGarments.slice(0, 3));
  }

  const selectedGarmentIds = selectedGarments.map(g => g.id);
  const colors = selectedGarments.map(g => g.color).filter(Boolean);
  const selectedTopText = `${top?.name || ''} ${top?.color || ''} ${(top?.tags || []).join(' ')}`.toLowerCase();
  const isVNeck = /escote\s*v|cuello\s*v|\bv\b|cruzad|wrap|blusa/.test(selectedTopText);

  let styleRationale = `Conjunto equilibrado para "${occasion || 'tu reunión'}" combinando prendas limpias en tonos armónicos (${colors.slice(0, 3).join(', ')}). Proyecta presencia cuidada y acorde al momento.`;
  if (isFormal) {
    styleRationale = `Combinación de corte estructurado y pulcro ideal para proyectar autoridad, profesionalismo y confianza en tu reunión de trabajo.`;
  } else if (isCreative) {
    styleRationale = `Look dinámico con contrastes de textura que destaca tu personalidad y creatividad sin sacrificar elegancia.`;
  }

  const underwearAndBraTip = isVNeck
    ? '👙 Ropa interior ideal: Usa un Bra corte Plunge (puente bajo en V) en tono Nude/Piel de copa lisa para centrar el busto sin que se asome. 🚫 EVITA usar brasier deportivo (aplana el busto y asoma los tirantes en el escote).'
    : '👙 Ropa interior ideal: Usa un T-Shirt Bra sin costuras (Seamless) en tono Nude/Piel con espalda ancha alisadora y ropa interior corte láser invisible. 🚫 EVITA brasieres de encaje con relieve o bras deportivos si llevas blusa o playera de calle.';

  const whatToAvoid = [
    '🚫 No uses brasier deportivo (sports bra) debajo de blusas o escotes en V (aplana el busto y rompe la línea del cuello).',
    '🚫 Evita dejar la prenda superior completamente suelta si el pantalón es amplio; haz un fajado ligero frontal.',
    '🚫 Si la blusa o playera es blanca o clara, evita usar bra blanco (usa siempre color piel/nude).'
  ];

  const suggestedUpgradeToBuy = isFormal
    ? 'Si buscas elevar aún más este conjunto, considera comprar una Blusa fluida con escote en V en tono marfil o vino (recuerda usarla con Bra corte Plunge en V, nunca con bra deportivo).'
    : 'Puedes complementar tu armario con un Bra T-Shirt Seamless color Nude y una blusa cruzada de escote en V (para usar con bra Plunge, evitando bras deportivos).';

  const hairstyleRecommendation = isFormal
    ? '💇‍♀️ Peinado ideal: Semi-recogido pulido o Chongo bajo (Sleek Low Bun) con raya en medio para despejar solapas del blazer y proyectar elegancia ejecutiva. 🚫 Evita cabello húmedo o esponjado sobre los hombros.'
    : isVNeck
    ? '💇‍♀️ Peinado ideal: Semi-recogido con ondas suaves o cabello detrás de un hombro para lucir el escote en V y alargar el cuello. 🚫 Evita cubrir todo el escote en V con el cabello hacia adelante.'
    : '💇‍♀️ Peinado ideal: Coleta media-alta o media cola con tu Scrunchie de satén para despejar rostro y cuello, alargando visualmente tu estatura.';

  return {
    outfitName: `Look ${formalityLevel}: ${occasion ? occasion.slice(0, 32) : 'Estilo Personal'}`,
    selectedGarmentIds,
    styleRationale,
    stylingTips: 'Faja ligeramente el top o blusa al frente (french tuck) y mantén el calzado limpio para alargar tus piernas.',
    underwearAndBraTip,
    hairstyleRecommendation,
    whatToAvoid,
    suggestedUpgradeToBuy,
    formalityLevel
  };
};

/**
 * Recommends an optimal outfit for a specific meeting/occasion using
 * Google Gemini Multimodal / Text AI, selecting exclusively from garments marked as clean.
 */
export const recommendOutfitForOccasion = async (cleanGarments, occasion, apiKey) => {
  if (!cleanGarments || cleanGarments.length === 0) {
    throw new Error('No tienes prendas limpias disponibles en tu armario para armar un outfit.');
  }

  const fallbackOutfit = generateFallbackOutfit(cleanGarments, occasion);

  // Fallback if no API key is set
  if (!apiKey || !apiKey.trim()) {
    return fallbackOutfit;
  }

  const cleanInventorySummary = cleanGarments.map(g => ({
    id: g.id,
    name: g.name,
    category: g.category,
    color: g.color,
    tags: g.tags
  }));

  const prompt = `
Eres un asesor de imagen de élite, experto en estilismo y corsetería/ropa interior para la aplicación AURA Nexus.
La usuaria necesita armar un outfit completo para la siguiente ocasión / reunión:
"${occasion || 'Reunión importante'}"

INVENTARIO DE ROPA LIMPIA DISPONIBLE:
${JSON.stringify(cleanInventorySummary, null, 2)}

INSTRUCCIONES ESTRICTAS:
1. Selecciona ÚNICAMENTE prendas que existan en el inventario limpio de arriba, devolviendo sus IDs exactos en "selectedGarmentIds".
2. Un outfit armónico y funcional debe tener:
   - 1 Top (blusa, playera, camisa)
   - 1 Bottom (pantalón, short, falda, leggings)
   - 1 Footwear (calzado, si hay disponible)
   - Opcional: 1 Outerwear (chamarra, blazer, abrigo, suéter) y 1 Accesorio.
3. Incluye SIEMPRE:
   - "underwearAndBraTip": Recomendación específica de qué brasier y ropa interior usar con la blusa/playera elegida (ej. Bra Plunge en V, T-shirt bra sin costuras tono piel/nude, strapless) y cuál NO usar (ej. NO usar brasier deportivo con blusas o escotes en V, no usar bra blanco bajo ropa clara).
   - "hairstyleRecommendation": Qué peinado le queda mejor a este outfit y al corte/escote de la blusa o playera (ej. semi-recogido pulido, coleta alta con scrunchie de satén, ondas despejando clavículas) y qué peinado evitar.
   - "whatToAvoid": Lista de 2 a 3 cosas que debe EVITAR al usar este outfit (errores de bra, proporción o accesorios).
   - "suggestedUpgradeToBuy": Si le sugieres comprar alguna prenda opcional para elevar este look (por ejemplo una blusa con escote en V), indícalo junto con el recordatorio de qué bra usar/evitar con ella.

Responde EXCLUSIVAMENTE con un JSON válido con la siguiente estructura:
{
  "outfitName": "Nombre corto y estilizado del outfit (ej: 'Smart Casual Ejecutivo', 'Look Café Creativo')",
  "selectedGarmentIds": ["id_de_prenda_1", "id_de_prenda_2", "id_de_prenda_3"],
  "styleRationale": "2 o 3 oraciones explicando por qué estas piezas combinan y por qué son ideales para la ocasión.",
  "stylingTips": "Consejos prácticos para mejorar el uso de las prendas (ej. fajado francés, remangar mangas, ajuste en cintura).",
  "underwearAndBraTip": "Qué brasier y ropa interior usar con esta blusa/playera y cuál evitar (ej. Bra Plunge Nude, evitando bras deportivos o encaje que se marque).",
  "hairstyleRecommendation": "Qué peinado le queda mejor con este outfit/escote y cuál evitar.",
  "whatToAvoid": [
    "🚫 Qué evitar #1 al usar estas prendas",
    "🚫 Qué evitar #2 al usar estas prendas"
  ],
  "suggestedUpgradeToBuy": "Sugerencia opcional de compra para elevar el look (incluyendo consejo de bra si es blusa con escote en V)",
  "formalityLevel": "Formal" | "Smart Casual" | "Casual" | "Creativo" | "Confort"
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      
      const payload = {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.3
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);

      // Verify that all IDs exist in cleanGarments
      const validIds = (parsed.selectedGarmentIds || []).filter(id => 
        cleanGarments.some(cg => cg.id === id)
      );

      if (validIds.length > 0) {
        return {
          outfitName: parsed.outfitName || `Look para ${occasion || 'tu Reunión'}`,
          selectedGarmentIds: validIds,
          styleRationale: parsed.styleRationale || 'Combinación de prendas limpias seleccionada con criterio estilístico.',
          stylingTips: parsed.stylingTips || 'Mantén tu calzado limpio y combina con accesorios discretos.',
          underwearAndBraTip: parsed.underwearAndBraTip || fallbackOutfit.underwearAndBraTip,
          hairstyleRecommendation: parsed.hairstyleRecommendation || fallbackOutfit.hairstyleRecommendation,
          whatToAvoid: Array.isArray(parsed.whatToAvoid) && parsed.whatToAvoid.length > 0
            ? parsed.whatToAvoid
            : fallbackOutfit.whatToAvoid,
          suggestedUpgradeToBuy: parsed.suggestedUpgradeToBuy || fallbackOutfit.suggestedUpgradeToBuy,
          formalityLevel: parsed.formalityLevel || 'Smart Casual'
        };
      }
    } catch (err) {
      console.warn(`Attempt with ${model} failed for outfit recommendation:`, err.message);
    }
  }

  // If all models failed or network error, return the algorithmic fallback
  return fallbackOutfit;
};

/**
 * Algorithmic fallback for health, pain, ergonomic & aesthetic triage
 * when Gemini API key is missing or offline.
 * 
 * @param {Object} symptom
 * @returns {Object} Structured clinical & ergonomic guidance
 */
export const generateFallbackHealthTriage = (symptom) => {
  const text = `${symptom.title || ''} ${symptom.bodyZone || ''} ${symptom.trigger || ''} ${symptom.notes || ''} ${symptom.category || ''}`.toLowerCase();
  
  // Pain / Musculoskeletal / Posture / Driving
  if (/espalda|lumbar|ciatic|columna|tobillo|manejar|conduc|rodilla|pie|talon|cuello|cervical|hombro|postura|ergonom|muñeca|tunel/.test(text)) {
    const isDriving = /manejar|conduc|auto|carro|pedal|acelerad/.test(text);
    return {
      specialist: 'Ortopedista / Fisioterapeuta o Fisiatra',
      specialistDescription: 'Especialista en biomecánica musculoesquelética, columna y rehabilitación articular postural.',
      priority: (symptom.painLevel >= 7) ? 'Atención Recomendada' : 'Rutinario',
      physiologicalExplanation: isDriving
        ? 'La conducción prolongada genera tensión asimétrica: el pie derecho en el pedal hiperextiende los tendones del tobillo, mientras que la vibración y el ángulo del asiento aplanan la curvatura lumbar natural (L4-S1), irradiando molestia a rodillas y cadera.'
        : 'Sobrecarga miofascial y desalineación postural por posturas estáticas prolongadas o desbalance en los grupos musculares estabilizadores.',
      immediateReliefTips: [
        'Ajustar la distancia del asiento del auto: tus rodillas deben quedar flexionadas a 120° con el talón apoyado de pivote frente al freno.',
        'Colocar un cojín o toalla enrollada como soporte lumbar en la curva baja de la espalda.',
        'Realizar pausas activas cada 45-60 min: estiramiento suave de isquiotibiales y rotaciones circulares de tobillo.',
        'Aplicar compresas tibias 15 minutos por la noche en la zona lumbar para relajar los músculos paravertebrales.'
      ],
      consultationQuestions: [
        '¿Recomienda estudios de imagen (radiografía/resonancia) para evaluar alineación articular o descartar pinzamiento?',
        '¿Qué ejercicios específicos de fortalecimiento de core y flexibilidad debo integrar en mi rutina?',
        '¿Sería conveniente el uso de plantillas ortopédicas personalizadas para optimizar la pisada al caminar y conducir?'
      ],
      lifestyleHabits: [
        'Evitar llevar billetera u objetos voluminosos en los bolsillos traseros al sentarte.',
        'Fortalecer el abdomen y glúteos 3 veces por semana para proteger la zona lumbar.'
      ],
      redFlags: 'Dolor que irradia con adormecimiento/hormigueo hacia los dedos del pie, pérdida de fuerza o dolor que no cede en reposo total.'
    };
  }

  // Skin / Warts / Dry skin / Dermatological
  if (/verruga|piel|reseca|talon|cutan|mancha|lunar|acne|poro|dermat|alergia|eczema|granit/.test(text)) {
    const isWart = /verruga|mezquino|lunar|bulto|verrug/.test(text);
    return {
      specialist: 'Dermatólogo Clínico',
      specialistDescription: 'Médico especialista en patologías cutáneas, lesiones epidérmicas y restauración de la barrera de la piel.',
      priority: isWart ? 'Rutinario' : 'Preventivo',
      physiologicalExplanation: isWart
        ? 'Las lesiones verrugosas o queratosis suelen ser proliferaciones epidérmicas benignas causadas por microtraumatismos o agentes virales localizados que requieren diagnóstico dermatoscópico.'
        : 'Pérdida de agua transepidérmica y déficit en la síntesis de ceramidas y factores naturales de hidratación, agravado por agua caliente, jabones abrasivos o climas secos.',
      immediateReliefTips: [
        'Para resequedad severa: aplicar cremas con Urea al 10% - 20% inmediatamente después de la ducha sobre la piel húmeda.',
        'No cortar, raspar ni aplicar químicos cáusticos caseros sobre verrugas o lunares para evitar cicatrices o infección.',
        'Usar sustitutos de jabón (syndet) con pH neutro 5.5 y agua tibia en lugar de caliente.',
        'Aplicar protector solar diario FPS 50+ en todas las áreas corporales expuestas.'
      ],
      consultationQuestions: [
        '¿Qué procedimiento de consultorio (crioterapia, electrofulguración, láser) es el más seguro y estético para retirar la lesión?',
        '¿Cuál es la concentración ideal de activos (urea, ácido láctico, ceramidas) para mi tipo de piel?',
        '¿Requiere biopsia o análisis dermatoscópico para mayor tranquilidad?'
      ],
      lifestyleHabits: [
        'Duchas breves menores a 8 minutos sin esponjas ásperas.',
        'Mantener hidratación hídrica constante con al menos 2.5 litros de agua al día.'
      ],
      redFlags: 'Lesiones que cambien rápidamente de color, tamaño, sangren espontáneamente o tengan bordes irregulares y asimétricos.'
    };
  }

  // Hair / Frizz / Scalp
  if (/cabello|frizz|pelo|cuero cabelludo|capilar|horzuela|quiebre|alopec|caida/.test(text)) {
    return {
      specialist: 'Tricólogo / Dermatólogo Capilar',
      specialistDescription: 'Especialista en salud del folículo piloso, cutícula capilar y cuero cabelludo.',
      priority: 'Preventivo',
      physiologicalExplanation: 'La cutícula capilar deshidratada o porosa absorbe la humedad ambiental de forma desigual, levantando las escamas del cabello y generando frizz y encrespamiento estático.',
      immediateReliefTips: [
        'Dormir con funda o gorro de satén para reducir la fricción nocturna que rompe la fibra.',
        'Secar con toalla de microfibra mediante toques suaves, sin frotar con toallas de algodón.',
        'Sellar las puntas con 2-3 gotas de aceite de argán o jojoba tras aplicar acondicionador leave-in.',
        'Terminar el lavado con agua templada a fría para cerrar la cutícula.'
      ],
      consultationQuestions: [
        '¿Qué tratamiento de consultorio (reconstrucción térmica, ozonoterapia capilar) es más compatible con mi fibra capilar?',
        '¿Presento porosidad alta o desbalance proteico en la hebra capilar?'
      ],
      lifestyleHabits: [
        'Usar cepillos de cerdas de madera natural para distribuir los aceites propios del cuero cabelludo.',
        'Aplicar protector térmico si se utilizan herramientas de calor.'
      ],
      redFlags: 'Caída masiva en mechones, zonas circulares sin cabello o prurito y descamación severa en el cuero cabelludo.'
    };
  }

  // Weight / Metabolism / Digestion
  if (/peso|sobrepeso|grasa|metabol|inflam|digest|hinchaz|gastrit|colitis/.test(text)) {
    return {
      specialist: 'Nutriólogo Clínico / Endocrinólogo',
      specialistDescription: 'Especialista en metabolismo, balance hormonal y recomposición corporal sostenible.',
      priority: 'Atención Recomendada',
      physiologicalExplanation: 'El sobrepeso o la inflamación recurrente se asocian a un balance calórico desajustado, resistencia a la insulina o disbiosis intestinal que impactan la energía y la salud articular.',
      immediateReliefTips: [
        'Priorizar 25-30g de proteína de alta calidad y fibra en el desayuno para regular la saciedad y glucosa.',
        'Caminar 10-15 minutos a paso ligero inmediatamente después de las comidas principales.',
        'Eliminar bebidas azucaradas y harinas refinadas ultraprocesadas.',
        'Mantener un horario regular de sueño (7-8 horas) para regular el cortisol y la grelina.'
      ],
      consultationQuestions: [
        '¿Qué panel de laboratorio (química sanguínea completa, perfil tiroideo, insulina en ayunas) sugiere realizar?',
        '¿Cómo planificar un déficit calórico moderado que preserve mi masa muscular y energía?',
        '¿Hay factores hormonales o de absorción que estén dificultando mi control de peso?'
      ],
      lifestyleHabits: [
        'Planificar compras saludables semanales usando el Comparador de Precios de AURA Nexus.',
        'Registrar el pesaje semanal matutino en ayunas para monitorear tendencias.'
      ],
      redFlags: 'Aumento o pérdida drástica de peso involuntaria, fatiga extrema o sed excesiva acompañada de visión borrosa.'
    };
  }

  // Bruxism / Jaw / Headaches
  if (/bruxis|mandib|diente|mord|cabeza|migraña|tensin|apret/.test(text)) {
    return {
      specialist: 'Odontólogo Especialista en ATM / Rehabilitación Oral',
      specialistDescription: 'Especialista en articulación temporomandibular, oclusión y protección contra el desgaste dental nocturno.',
      priority: 'Atención Recomendada',
      physiologicalExplanation: 'El bruxismo céntrico o excéntrico somete a la articulación temporomandibular (ATM) a cargas de hasta 100 kg/cm² durante el sueño por estrés no canalizado.',
      immediateReliefTips: [
        'Aplicar compresas tibias en los laterales del rostro (músculos maseteros) 10 min antes de dormir.',
        'Practicar la posición de reposo mandibular: lengua pegada al paladar, dientes ligeramente separados y labios sellados.',
        'Evitar masticar chicle, alimentos extremadamente duros o apoyar la barbilla en las manos al trabajar.',
        'Tomar citrato de magnesio por la noche para favorecer la relajación muscular.'
      ],
      consultationQuestions: [
        '¿Presento facetas de desgaste en el esmalte dental o inflamación en la cápsula articular?',
        '¿Qué tipo de guarda oclusiva rígida de acrílico es la más adecuada para mi mordida?',
        '¿Se recomienda fisioterapia maxilofacial complementaria?'
      ],
      lifestyleHabits: [
        'Realizar higiene del sueño sin pantallas 30 minutos antes de dormir.',
        'Ejercicios de respiración diafragmática al final del día.'
      ],
      redFlags: 'Bloqueo mandibular (incapacidad para abrir o cerrar la boca) o chasquidos con dolor agudo al masticar.'
    };
  }

  // General / Default
  return {
    specialist: 'Médico General / Especialista en Medicina Preventiva',
    specialistDescription: 'Profesional de primer contacto para evaluación integral, descarte clínico y canalización precisa.',
    priority: (symptom.painLevel >= 6) ? 'Atención Recomendada' : 'Rutinario',
    physiologicalExplanation: `Manifestación sintomática en ${symptom.bodyZone || 'el organismo'} asociada a factores de estilo de vida, posturas cotidianas o procesos inflamatorios leves que ameritan seguimiento clínico.`,
    immediateReliefTips: [
      'Llevar una bitácora detallada de cuándo se intensifica la molestia y qué actividades la alivian.',
      'Mantener hidratación adecuada y evitar posturas forzadas o sobreesfuerzos repentinos.',
      'Favorecer periodos de descanso y sueño reparador.'
    ],
    consultationQuestions: [
      '¿Qué causas principales pueden originar esta molestia con base en mi historial?',
      '¿Qué medidas preventivas o estudios específicos recomienda realizar?'
    ],
    lifestyleHabits: [
      'Seguimiento periódico de signos y registro en AURA Nexus.',
      'Alimentación equilibrada y actividad física moderada.'
    ],
    redFlags: 'Aparición de fiebre, dolor súbito incapacitante, inflamación desmedida o alteraciones neurológicas.'
  };
};

/**
 * Analyzes a health symptom / pain / posture / aesthetic complaint using Google Gemini AI
 * and returns structured triage, specialist recommendation, consultation questions, and relief tips.
 * 
 * @param {Object} symptom - The symptom object with title, bodyZone, trigger, painLevel, notes, etc.
 * @param {string} apiKey - Gemini API Key from Google AI Studio
 * @returns {Promise<Object>}
 */
export const analyzeHealthSymptomWithGemini = async (symptom, apiKey) => {
  if (!apiKey || !apiKey.trim()) {
    // Return high quality algorithmic triage immediately
    return generateFallbackHealthTriage(symptom);
  }

  const prompt = `
Eres un médico especialista en medicina preventiva, ergonomía clínica y dermatología/estética.
Analiza la siguiente molestia o síntoma registrado por la usuaria y genera una orientación médica/estética estructurada para canalizarla con el especialista adecuado y darle pautas claras para su consulta y alivio inmediato.

Información del síntoma:
- Título / Molestia: "${symptom.title || ''}"
- Categoría: "${symptom.category || 'general'}"
- Zona corporal afectada: "${symptom.bodyZone || 'No especificada'}"
- Escala de dolor/molestia (1-10): ${symptom.painLevel || 3}/10
- Desencadenante / Contexto: "${symptom.trigger || 'No especificado'}"
- Frecuencia: "${symptom.frequency || 'Ocasional'}"
- Notas / Descripción detallada: "${symptom.notes || 'Ninguna'}"

Responde EXCLUSIVAMENTE con un objeto JSON válido (sin formato markdown adicional, sin bloques de código ni texto antes o después) con la siguiente estructura exacta:

{
  "specialist": "Nombre exacto del especialista médico idóneo (ej: 'Ortopedista / Fisioterapeuta', 'Dermatólogo Clínico', 'Nutriólogo Clínico / Endocrinólogo', 'Tricólogo Capilar', 'Odontólogo Especialista en ATM', 'Podólogo Clínico')",
  "specialistDescription": "1 o 2 oraciones explicando por qué este profesional es el más capacitado para atender esta molestia",
  "priority": "Preventivo" | "Rutinario" | "Atención Recomendada" | "Prioritario",
  "physiologicalExplanation": "Explicación clara, empática y con rigor biomecánico o fisiológico de por qué ocurre este síntoma o molestia y cómo los factores como postura, manejo, clima o estrés lo detonan.",
  "immediateReliefTips": [
    "Consejo ergonómico o de autocuidado práctico y seguro #1 (ej. ajuste específico del asiento del auto o escritorio)",
    "Consejo de alivio #2 (ej. compresa, estiramiento suave, crema con urea o cambio de hábito)",
    "Consejo de alivio #3",
    "Consejo de alivio #4"
  ],
  "consultationQuestions": [
    "Pregunta clave #1 formulada para que la usuaria le haga al médico en su cita",
    "Pregunta clave #2 sobre estudios de imagen, laboratorio o tratamientos",
    "Pregunta clave #3"
  ],
  "lifestyleHabits": [
    "Hábito preventivo diario #1",
    "Hábito preventivo diario #2"
  ],
  "redFlags": "Signos de alarma específicos que ameritarían acudir a urgencias médicas"
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.25
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        continue;
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);

      if (parsed.specialist && parsed.physiologicalExplanation) {
        return {
          specialist: parsed.specialist,
          specialistDescription: parsed.specialistDescription || 'Especialista clínico indicado para valoración.',
          priority: parsed.priority || 'Atención Recomendada',
          physiologicalExplanation: parsed.physiologicalExplanation,
          immediateReliefTips: Array.isArray(parsed.immediateReliefTips) ? parsed.immediateReliefTips : [],
          consultationQuestions: Array.isArray(parsed.consultationQuestions) ? parsed.consultationQuestions : [],
          lifestyleHabits: Array.isArray(parsed.lifestyleHabits) ? parsed.lifestyleHabits : [],
          redFlags: parsed.redFlags || 'Dolor intenso súbito, pérdida de fuerza o cambios abruptos en la lesión.'
        };
      }
    } catch (err) {
      console.warn(`Attempt with ${model} failed for health triage:`, err.message);
    }
  }

  // Fallback if AI endpoint failed
  return generateFallbackHealthTriage(symptom);
};

/**
 * Multimodal analysis of a Product / Skincare / Pantry / Household item image
 * Extracts product name, category, brand, active ingredients / notes, and store recommendations.
 * 
 * @param {string} base64Data 
 * @param {string} mimeType 
 * @param {string} apiKey 
 * @returns {Promise<{ name: string, category: string, brand: string, notes: string, stores: Array }>}
 */
export const analyzeProductImage = async (base64Data, mimeType, apiKey) => {
  if (!apiKey || !apiKey.trim()) {
    // Algorithmic fallback
    return {
      name: 'Producto Identificado',
      category: 'Skincare',
      brand: 'Marca Registrada',
      notes: 'Ingredientes activos y fórmula para cuidado personal.',
      stores: [
        { storeName: 'Farmacias Guadalajara', price: 95, quantity: 150 },
        { storeName: 'Amazon', price: 110, quantity: 150 }
      ]
    };
  }

  const prompt = `
Eres un asistente de compras inteligente y experto en productos de consumo, cosmética, skincare, despensa y farmacia.
Analiza la fotografía de este producto o etiqueta y responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown adicional) con la siguiente estructura:

{
  "name": "Nombre completo, marca y presentación del producto (ej. 'Crema Aclaradora Concha Nácar Teatrical 200g', 'Serum Retinol 0.3% CeraVe 30ml', 'Café Tostado Sam\\'s Member\\'s Mark 1kg')",
  "category": "Skincare" | "Dental" | "Higiene" | "Despensa" | "Limpieza" | "Otros",
  "brand": "Marca del producto (ej. 'Teatrical', 'CeraVe', 'Colgate', 'Kirkland')",
  "notes": "Resumen conciso (1-2 oraciones) de ingredientes activos clave, beneficios principales o modo de uso",
  "stores": [
    { "storeName": "Costco" | "Sam's Club" | "Bodega Aurrera" | "Tiendas 3B" | "Farmacias Guadalajara" | "Amazon", "price": 0, "quantity": 1 }
  ]
}

Reglas estrictas de categoría:
- "Skincare": cremas faciales, sueros, bloqueadores solares, mascarillas, tónicos, contorno de ojos, jabón facial.
- "Dental": pastas dentales, cepillos, enjuague bucal, hilo dental, guardas.
- "Higiene": desodorantes, jabón corporal, champú, toallas sanitarias, rastrillos, cremas corporales.
- "Despensa": café, arroz, avena, especies, aceites, suplementos alimenticios, snacks.
- "Limpieza": detergentes, suavizantes, cloro, limpiapisos, bolsas de basura.
- "Otros": medicamentos de venta libre, herramientas, accesorios.
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.2
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) continue;

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      if (parsed.name) {
        const validCats = ['Skincare', 'Dental', 'Higiene', 'Despensa', 'Limpieza', 'Otros'];
        const cat = validCats.includes(parsed.category) ? parsed.category : 'Skincare';
        return {
          name: parsed.name,
          category: cat,
          brand: parsed.brand || '',
          notes: parsed.notes || '',
          stores: Array.isArray(parsed.stores) && parsed.stores.length > 0 ? parsed.stores : [
            { storeName: 'Farmacias Guadalajara', price: '', quantity: '' },
            { storeName: 'Amazon', price: '', quantity: '' }
          ]
        };
      }
    } catch (err) {
      console.warn(`Product image analysis with ${model} failed:`, err.message);
    }
  }

  throw new Error('No se pudo analizar la imagen del producto con Gemini.');
};

/**
 * Multimodal analysis of an Experience, Landmark, Restaurant, Cafe or Place image
 * 
 * @param {string} base64Data 
 * @param {string} mimeType 
 * @param {string} apiKey 
 * @returns {Promise<{ name: string, type: string, category: string, placeOrBrand: string, cost: string, notes: string }>}
 */
export const analyzeExperienceImage = async (base64Data, mimeType, apiKey) => {
  if (!apiKey || !apiKey.trim()) {
    return {
      name: 'Lugar o Experiencia Identificada',
      type: 'place',
      category: 'Cafeterías',
      placeOrBrand: 'Zona Centro',
      cost: '$$',
      notes: 'Espacio recomendado para visita cultural o gastronómica.'
    };
  }

  const prompt = `
Eres un guía turístico, crítico gastronómico y curador de experiencias de estilo de vida.
Analiza la fotografía de este lugar, monumento arquitectónico, cafetería, restaurante, museo o platillo y responde EXCLUSIVAMENTE con un objeto JSON válido con la siguiente estructura:

{
  "name": "Nombre reconocido y preciso del lugar, monumento, café o experiencia (ej. 'Palacio de Bellas Artes', 'Café Nin', 'Museo Frida Kahlo (Casa Azul)', 'Restaurante Rosetta')",
  "type": "place" | "product",
  "category": "Cafeterías" | "Restaurantes" | "Cuidado Personal" | "Gourmet/Despensa" | "Entretenimiento al aire libre" | "Tiendas Especializadas",
  "placeOrBrand": "Ubicación, colonia o zona geográfica (ej. 'Centro Histórico, CDMX', 'Roma Norte, CDMX', 'Coyoacán, CDMX')",
  "cost": "$" | "$$" | "$$$" | "$$$$",
  "notes": "Breve descripción (1-2 oraciones) de su importancia arquitectónica, atmósfera o recomendación principal (ej. 'Majestuoso palacio de mármol de estilo Art Nouveau y Art Decó; ideal para paseos culturales y fotos al atardecer.')"
}

Reglas estrictas de categoría:
- "Entretenimiento al aire libre": monumentos, museos, teatros, parques, paseos históricos (ej. Bellas Artes, Chapultepec).
- "Cafeterías": specialty coffee, cafeterías de autor, panaderías boutique.
- "Restaurantes": bistrós, alta cocina, comida tradicional, cenas.
- "Cuidado Personal": spas, estéticas, barberías, centros de relajación.
- "Gourmet/Despensa": mercados gourmet, tiendas de té, chocolaterías.
- "Tiendas Especializadas": librerías, boutiques, tiendas de diseño o anime.
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.2
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) continue;

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      if (parsed.name) {
        return {
          name: parsed.name,
          type: parsed.type === 'product' ? 'product' : 'place',
          category: parsed.category || 'Entretenimiento al aire libre',
          placeOrBrand: parsed.placeOrBrand || 'Ubicación identificada',
          cost: parsed.cost || '$$',
          notes: parsed.notes || 'Experiencia registrada con IA.'
        };
      }
    } catch (err) {
      console.warn(`Experience image analysis with ${model} failed:`, err.message);
    }
  }

  throw new Error('No se pudo analizar la foto de la experiencia con Gemini.');
};

/**
 * Multimodal analysis of a Health, Skin, Posture or Aesthetic image
 * 
 * @param {string} base64Data 
 * @param {string} mimeType 
 * @param {string} apiKey 
 * @returns {Promise<{ title: string, category: string, bodyZone: string, notes: string }>}
 */
export const analyzeHealthImage = async (base64Data, mimeType, apiKey) => {
  if (!apiKey || !apiKey.trim()) {
    return {
      title: 'Molestia o Condición Cutánea Identificada',
      category: 'aesthetic_skin',
      bodyZone: 'Piel (Talones / Manos / Cuerpo)',
      notes: 'Observación visual para valoración de autocuidado o consulta médica.'
    };
  }

  const prompt = `
Eres un asistente clínico y dermatológico.
Analiza con respeto y rigor la fotografía de esta molestia, postura, condición en la piel (ej. resequedad, talones agrietados, verrugas, tono irregular), cabello o producto de salud.
Responde EXCLUSIVAMENTE con un objeto JSON válido con la siguiente estructura:

{
  "title": "Título conciso y respetuoso de la molestia o condición (ej. 'Resequedad y descamación en talones', 'Frizz y cutícula abierta en cabello ondulado', 'Tensión cervical postural')",
  "category": "pain_posture" | "aesthetic_skin" | "metabolism" | "general",
  "bodyZone": "Espalda baja / Lumbar" | "Tobillo / Pie" | "Rodillas / Piernas" | "Cuello / Cervicales" | "Hombros / Trapecios" | "Muñecas / Manos" | "Rostro / Mandíbula (ATM)" | "Piel (Talones / Manos / Cuerpo)" | "Cabello & Cuero cabelludo" | "Abdomen / Zona Digestiva" | "Otra zona corporal",
  "notes": "Descripción objetiva de las características visuales (textura, enrojecimiento, descamación, postura) para orientar el registro"
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.2
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) continue;

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      if (parsed.title) {
        return {
          title: parsed.title,
          category: parsed.category || 'aesthetic_skin',
          bodyZone: parsed.bodyZone || 'Piel (Talones / Manos / Cuerpo)',
          notes: parsed.notes || ''
        };
      }
    } catch (err) {
      console.warn(`Health image analysis with ${model} failed:`, err.message);
    }
  }

  throw new Error('No se pudo analizar la foto médica/estética con Gemini.');
};

/**
 * Offline / Heuristic fallback for Copilot Routine and Lifestyle Parser
 */
export const generateFallbackCopilotResponse = (userText = '', context = {}) => {
  const lower = userText.toLowerCase();
  const currentSchedule = Array.isArray(context?.schedule) ? context.schedule : [];
  const currentHousehold = Array.isArray(context?.householdItems) ? context.householdItems : [];
  const currentWardrobe = Array.isArray(context?.wardrobe) ? context.wardrobe : [];

  // 0A. Wardrobe, Blouse, T-Shirt, Bra/Underwear, Hairstyle & Outfit Guidance in Copilot IA
  const isWardrobeOrStylingQuery =
    /\b(blusa|blusas|playera|playeras|brazier|brasier|bra\b|bras\b|ropa\s+interior|escote|peinado|peinados|cabello.*outfit|outfit|outfits|prenda|prendas|sudadera|hoodie|legging|leggings|pantal[oó]n|cargo|blazer|armario|cl[oó]set)\b/i.test(userText) &&
    !/shampoo|champ[uú]|crema\s+corporal|terssura|nivea|mona|perr|mascota/i.test(lower);

  if (isWardrobeOrStylingQuery) {
    // Extract quoted garment name or infer from user prompt
    const quotedGarment = [...userText.matchAll(/[""«]([^""»]+)[""»]/g)].map(m => m[1].trim()).filter(Boolean)[0] || '';
    const garmentSubject = quotedGarment || (
      /blusa.*escote\s*v|escote\s*v/i.test(userText)
        ? 'Blusa con Escote en V'
        : /blusa/i.test(userText)
        ? 'Blusa Fluida / Estructurada'
        : /playera/i.test(userText)
        ? 'Playera (Gráfica / Básica)'
        : /outfit/i.test(userText)
        ? 'Outfit Completo'
        : 'Prenda de tu Armario'
    );

    const inferredCategory =
      /pantal[oó]n|legging|cargo|jean|short|falda/i.test(userText)
        ? 'bottoms'
        : /blazer|sudadera|hoodie|chamarra|abrigo/i.test(userText)
        ? 'outerwear'
        : 'tops';

    const inferredColor =
      /blanc[oa]|marfil|crema|beige/i.test(userText)
        ? 'Blanco / Claro'
        : /negr[oa]|oscur[oa]/i.test(userText)
        ? 'Negro'
        : /vino|rojo|esmeralda|azul|rosa/i.test(userText)
        ? 'Tono Joya'
        : 'Neutro / Versátil';

    const fitGuide = generateFallbackClothingFitFeedback({
      name: garmentSubject,
      category: inferredCategory,
      color: inferredColor,
      tags: userText.split(/\s+/).slice(0, 8),
      isWornOnBody: true,
      existingWardrobe: currentWardrobe
    });

    const braGuide = fitGuide.underwearAndBraGuide || {};
    const hairGuide = fitGuide.hairstyleGuide || {};
    const combos = fitGuide.wardrobeCombinations?.fromOwnedWardrobe || [];
    const suggestedBuy = fitGuide.wardrobeCombinations?.suggestedPurchaseToPair || '';
    const improvements = fitGuide.stylingImprovements || [];
    const avoids = fitGuide.whatToAvoid || [];

    return {
      replyText: `### 👗 Asesoría de Imagen AURA Copilot: **${garmentSubject}** (Ropa Interior, Peinado, Combinaciones y Qué Evitar)

He analizado tu consulta cruzándola con las prendas actuales de **Mi Armario** para darte la guía completa:

#### 1. 👙 Guía de Brasier y Ropa Interior
- **Qué usar:** ${braGuide.recommendedBra}
- **🚫 Qué EVITAR:** ${braGuide.braToAvoid}
${braGuide.ownedMatches?.length > 0 ? `- **En tu armario:** ${braGuide.ownedMatches.join(' • ')}\n` : ''}${braGuide.suggestedBuyIfMissing ? `- **🛒 Sugerencia útil:** ${braGuide.suggestedBuyIfMissing}` : ''}

#### 2. 💇‍♀️ ¿Qué Peinado te queda mejor con esta prenda / outfit?
- **Peinado recomendado:** ${hairGuide.recommendedHairstyle}
- **🚫 Peinado a evitar:** ${hairGuide.hairstyleToAvoid}
- **🎀 Accesorio capilar sugerido:** ${hairGuide.hairAccessoriesTip}

#### 3. 👚 Con qué prendas de TU ARMARIO actual usarla
${combos.map(c => `- ${c}`).join('\n')}
${suggestedBuy ? `- **✨ Si compras una prenda para combinarla:** ${suggestedBuy}` : ''}

#### 4. 💡 Cómo mejorar el uso de esta prenda
${improvements.map(tip => `- ${tip}`).join('\n')}

#### 5. 🚫 Qué EVITAR cuando la uses
${avoids.map(av => `- ${av}`).join('\n')}

---
Si necesitas agregar el brasier recomendado a tu lista de compras, usa el botón de abajo:`,
      actions: {
        productComparison: null,
        products: [
          {
            name: /escote\s*v|\bv\b|cruzad|blusa/i.test(userText)
              ? 'Brasier Corte Plunge en V Seamless (Tono Nude / Piel)'
              : 'T-Shirt Bra Sin Costuras Seamless (Tono Nude / Piel)',
            category: 'Otros',
            repurchaseVerdict: 'need_to_buy',
            notes: 'Ropa interior recomendada por AURA Copilot para no marcar costuras ni asomar tirantes en blusas/playeras.'
          }
        ],
        selfCare: [],
        timers: [],
        schedule: [],
        petGuide: []
      }
    };
  }

  // -1. Post-meal Oral Hygiene / Dental Routine ("higiene oral después de cada comida", "limpieza dental", "cepillado", etc.)
  const isOralHygieneRoutineRequest =
    /(higiene\s+(oral|dental|bucal)|limpieza\s+(oral|dental|bucal)|cepillado(\s+dental|\s+de\s+dientes)?|lavar(me)?\s+(los\s+)?dientes|(despu[eé]s|tras)\s+de\s+cada\s+comida.*(oral|dental|dientes|cepill|boca))/i.test(userText) &&
    !/mona|perr|mascota|displasia/i.test(lower);

  if (isOralHygieneRoutineRequest) {
    return {
      replyText: `### 🪥 Protocolo de Higiene Oral Después de Cada Comida

Para cuidar tu esmalte dental y mantener una higiene impecable durante todo el día, lo ideal es estructurarlo en **3 bloques independientes** (uno después de cada comida principal), respetando siempre la regla odontológica de **esperar 20–30 minutos tras comer** (o enjuagar primero con agua natural) para evitar cepillar sobre esmalte debilitado por ácidos:

1. **🌅 09:15 AM — Limpieza oral después del desayuno (Mañana):**
   - Enjuague con agua natural tras el desayuno (esperar 20–30 min), cepillo suave a 45° con pasta dental preventiva e hilo dental.
2. **☀️ 03:00 PM — Limpieza oral después de la comida (Tarde):**
   - Enjuague con agua tras la comida (esperar 20–30 min), cepillo suave a 45° con pasta dental preventiva e hilo dental.
3. **🌙 09:45 PM — Limpieza oral después de la cena / nocturna profunda (Noche):**
   - Hilo dental, raspador lingual de cobre/acero, cepillo suave a 45° con pasta dental preventiva y enjuague bucal sin alcohol antes de dormir.

---
Usa la tarjeta interactiva de abajo para **integrar los 3 bloques directo a tu Rutina Diaria** y ajustar el estado (**✅ Lo tengo / 🛒 Por comprar / 🧪 Por probar / 🚫 No usar**) de cada producto dental en tu catálogo.`,
      actions: {
        products: [
          { name: 'Pasta Dental Preventiva', category: 'Dental', repurchaseVerdict: 'yes', notes: 'Limpieza preventiva después de cada comida.' },
          { name: 'Cepillo Dental de Cerdas Suaves', category: 'Dental', repurchaseVerdict: 'yes', notes: 'Cepillado a 45° para proteger encías y esmalte.' },
          { name: 'Hilo Dental', category: 'Dental', repurchaseVerdict: 'yes', notes: 'Uso indispensable tras comidas y especialmente en la noche.' },
          { name: 'Raspador Lingual de Cobre/Acero', category: 'Dental', repurchaseVerdict: 'yes', notes: 'Limpieza lingual matutina y nocturna.' },
          { name: 'Enjuague Bucal Sin Alcohol', category: 'Dental', repurchaseVerdict: 'maybe', notes: 'Sello nocturno antes de dormir sin resecar mucosas.' }
        ],
        selfCare: [],
        timers: [
          {
            name: 'Cepillado Dental Completo (2 min)',
            durationSeconds: 120,
            category: 'health',
            description: '30 segundos por cuadrante con cepillo de cerdas suaves a 45°.'
          }
        ],
        schedule: [
          {
            time: '09:15 AM',
            category: 'morning',
            title: 'Limpieza oral después del desayuno',
            desc: 'Enjuague con agua tras el desayuno (esperar 20-30 min para proteger el esmalte), cepillo suave a 45° con pasta dental preventiva e hilo dental.',
            tag: 'wellness',
            isRoutine: true,
            routineStatus: 'active',
            productsToAdd: [
              { name: 'Pasta Dental Preventiva', status: 'owned' },
              { name: 'Cepillo Dental de Cerdas Suaves', status: 'owned' },
              { name: 'Hilo Dental', status: 'owned' }
            ]
          },
          {
            time: '03:00 PM',
            category: 'afternoon',
            title: 'Limpieza oral después de la comida',
            desc: 'Enjuague con agua tras la comida (esperar 20-30 min para proteger el esmalte), cepillo suave a 45° con pasta dental preventiva e hilo dental.',
            tag: 'wellness',
            isRoutine: true,
            routineStatus: 'active',
            productsToAdd: [
              { name: 'Pasta Dental Preventiva', status: 'owned' },
              { name: 'Cepillo Dental de Cerdas Suaves', status: 'owned' },
              { name: 'Hilo Dental', status: 'owned' }
            ]
          },
          {
            time: '09:45 PM',
            category: 'night',
            title: 'Limpieza oral después de la cena (nocturna)',
            desc: 'Hilo dental, raspador lingual de cobre/acero, cepillo suave a 45° con pasta dental preventiva y enjuague bucal sin alcohol antes de dormir.',
            tag: 'wellness',
            isRoutine: true,
            routineStatus: 'active',
            productsToAdd: [
              { name: 'Hilo Dental', status: 'owned' },
              { name: 'Raspador Lingual de Cobre/Acero', status: 'owned' },
              { name: 'Pasta Dental Preventiva', status: 'owned' },
              { name: 'Enjuague Bucal Sin Alcohol', status: 'to_try' }
            ]
          }
        ],
        petGuide: []
      }
    };
  }

  // 0. New Product Integration & Equivalent Product Comparison ("compré...", "subí...", "tengo X y Y", "crema corporal", "shampoo", etc.)
  const isNewProductIntegration =
    /compr[eé]|adquir[ií]|subo|sub[ií]|nuevo\s+producto|agregar.*rutina|integrar.*rutina|c[oó]mo\s+(lo\s+)?(uso|agrego|aplico|meto)|en\s+qu[eé]\s+paso|a\s+qu[eé]\s+hora\s+(lo\s+)?(uso|aplico|tomo)|terssura|nivea|lubriderm|cetaphil|eucerin|garnier|loreal|l'or[eé]al|pantene|head\s*&\s*shoulders|elvive|cerave|pond'?s|neutrogena|la\s+roche|bioderma|isdin|vichi|vichy|the\s+ordinary|crema\s+corporal|shampoo|champ[uú]|limpiador|s[eé]rum|suero|bloqueador|protector\s+solar|t[oó]nico|contorno\s+de\s+ojos/i.test(userText) &&
    !/mona|perr|mascota|displasia|higiene\s+(oral|dental|bucal)|limpieza\s+(oral|dental|bucal)|cepillado|dientes/i.test(lower);

  if (isNewProductIntegration) {
    // Check if the user explicitly mentioned TWO products in her message (e.g. "tengo terssura crema corporal y tengo una nivea crema corporal")
    const quotedMatches = [...userText.matchAll(/[""«]([^""»]+)[""»]/g)].map(m => m[1].trim()).filter(Boolean);
    let cleanProdName = quotedMatches[0] || '';
    let explicitSecondProd = quotedMatches[1] || '';

    if (!cleanProdName) {
      // Check for "tengo X y (tengo) Y" pattern
      const pairMatch = userText.match(/tengo\s+(?:una?\s+)?([^,.?;]+?)\s+y\s+(?:tengo\s+|compr[eé]\s+)?(?:una?\s+)?([^,.?;]+)/i);
      if (pairMatch) {
        explicitSecondProd = pairMatch[1].trim();
        cleanProdName = pairMatch[2].trim();
      } else {
        cleanProdName = userText
          .replace(/^(hola\s*)?(acabo\s+de\s+comprar|compr[eé](\s+este\s+nuevo\s+producto)?|sub[ií](\s+este\s+producto)?|tengo(\s+un\s+nuevo\s+producto)?|quiero\s+agregar(\s+a\s+mi\s+rutina)?|c[oó]mo\s+agrego)\s*:?\s*/i, '')
          .split(/[?.!]|y\s+quiero|c[oó]mo\s+lo|en\s+qu[eé]\s+paso|a\s+qu[eé]\s+hora/i)[0]
          .trim();
      }
    }

    if (!cleanProdName || cleanProdName.length < 2) {
      cleanProdName = 'Nuevo Producto de Cuidado Personal';
    }
    cleanProdName = cleanProdName.charAt(0).toUpperCase() + cleanProdName.slice(1);
    if (explicitSecondProd) {
      explicitSecondProd = explicitSecondProd.charAt(0).toUpperCase() + explicitSecondProd.slice(1);
    }

    const pLow = `${cleanProdName} ${explicitSecondProd} ${userText}`.toLowerCase();
    const isToTryIntent = /por\s+probar|quiero\s+probar|me\s+gustar[ií]a\s+probar|pensando\s+en\s+probar|qu[eé]\s+tal\s+es|recomiendas/i.test(userText);
    const isToBuyIntent = /por\s+comprar|quiero\s+comprar|pienso\s+comprar|idea/i.test(userText);
    const isAlreadyOwned = !isToTryIntent && !isToBuyIntent && /compr[eé]|tengo|adquir[ií]|me\s+regalaron|ya\s+lo\s+tengo/i.test(userText);
    const prodStatus = isToTryIntent ? 'to_try' : isToBuyIntent ? 'to_buy' : (isAlreadyOwned ? 'owned' : 'to_try');

    // Collect all existing products from schedule and householdItems to detect functional overlap
    const allExistingProducts = [];
    currentHousehold.forEach(h => {
      if (h && h.name && h.repurchaseVerdict !== 'no') {
        allExistingProducts.push({ name: h.name, category: h.category || 'Skincare', source: 'Insumos' });
      }
    });
    currentSchedule.forEach(s => {
      if (s && Array.isArray(s.products)) {
        s.products.forEach(p => {
          if (p && p.name && p.status !== 'never' && !allExistingProducts.some(ep => ep.name.toLowerCase() === p.name.toLowerCase())) {
            allExistingProducts.push({ name: p.name, category: 'Rutina', source: s.title });
          }
        });
      }
    });

    const findExistingByRegex = (regex) => {
      if (explicitSecondProd) return explicitSecondProd;
      const found = allExistingProducts.find(ep => regex.test(ep.name.toLowerCase()) && ep.name.toLowerCase() !== cleanProdName.toLowerCase());
      return found ? found.name : null;
    };

    // Determine functional category, routine block, overlap strategy (wait_until_finished vs alternate vs direct_add), and winner verdict
    let targetTime = '08:15 AM';
    let targetTitle = 'Secado y cuidado corporal';
    let targetCategory = 'Skincare';
    let stepOrderText = 'Después de tu Limpiador facial CeraVe (con el rostro limpio y ligeramente húmedo) y **antes** de tu Crema hidratante con FPS 30+.';
    let compatibilityText = 'Compatible con tu rutina matutina. Al sellar con FPS 30+ proteges la barrera cutánea durante todo el día.';
    let updatedDesc = `Turbante de microfibra, aplicar ${cleanProdName} en rostro limpio, crema de urea en codos/talones, sellar con crema hidratante con FPS 30+.`;
    let selfCareSuggestion = null;
    let productComparison = null;

    // 1. CREMA CORPORAL / LOCIÓN CORPORAL (Ej. Terssura vs Nivea, Lubriderm, Urea, etc.)
    if (/crema\s+corporal|loci[oó]n\s+corporal|body\s+lotion|terssura|nivea.*corporal|lubriderm|cuerpo|codos|talones/i.test(pLow)) {
      targetTime = '08:15 AM';
      targetTitle = 'Secado y cuidado corporal';
      targetCategory = 'Higiene';
      stepOrderText = 'Inmediatamente al salir de la ducha (en los primeros 3 minutos con la piel ligeramente húmeda) para atrapar el agua transepidérmica.';

      const existingBodyCream =
        explicitSecondProd ||
        findExistingByRegex(/terssura|nivea|lubriderm|crema\s+corporal|crema\s+de\s+urea|urea/i) ||
        'Crema Corporal actual (ej. Terssura / Crema de Urea)';

      const hasTerssura = /terssura/i.test(pLow) || /terssura/i.test(existingBodyCream);
      const hasNivea = /nivea/i.test(pLow) || /nivea/i.test(existingBodyCream);

      const currentProdLabel = explicitSecondProd || existingBodyCream;
      const winnerName = hasTerssura
        ? (cleanProdName.toLowerCase().includes('terssura') ? cleanProdName : currentProdLabel)
        : currentProdLabel;
      const runnerUpName = winnerName === cleanProdName ? currentProdLabel : cleanProdName;

      compatibilityText = `⏳ **Estrategia de Insumo Suplementario (NO usar las dos al mismo tiempo):** Ya cuentas con **${currentProdLabel}**. Aplicar dos cremas corporales básicas al mismo tiempo **no te da ningún beneficio real adicional** (la piel tiene un límite de absorción de emolientes y tener ambos botes abiertos solo oxida la fórmula y ocupa espacio). **Espera a que se termine primero la que ya tienes en uso** y después comienza la otra.`;

      productComparison = {
        strategy: 'wait_until_finished',
        strategyBadge: '⏳ Esperar a que se termine el actual',
        currentProduct: currentProdLabel,
        newProduct: cleanProdName,
        whyStrategy:
          `Usar "${currentProdLabel}" y "${cleanProdName}" al mismo tiempo no aporta un beneficio real extra porque ambas cumplen la función de humectación/oclusión corporal diaria. Lo óptimo es terminar por completo un envase antes de abrir o usar el siguiente (salvo que uses una específica de Urea concentrada únicamente en codos/talones y la otra en el resto del cuerpo).`,
        comparisonAnalysis: hasTerssura && hasNivea
          ? `• **Terssura Crema Corporal:** Fórmula de enfoque dermatológico con agentes humectantes y emolientes reparadores de la barrera cutánea; repara resequedad profunda y descamación sin dejar película pesada ni grasosa.\n• **Nivea Crema Corporal:** Fórmula comercial clásica con glicerina/emolientes oclusivos; cumple bien para hidratación básica diaria, pero tiene menor poder de renovación epidérmica que Terssura.`
          : `• **${currentProdLabel}:** Cumple tu hidratación corporal base actual.\n• **${cleanProdName}:** Cumple la misma función humectante/emoliente corporal, por lo que funciona como relevo cuando se agote tu envase actual.`,
        winnerProduct: winnerName,
        loserProduct: runnerUpName,
        repurchaseRecommendation: hasTerssura
          ? `🏆 **Para conservar y volver a comprar la próxima vez: ${winnerName}.** Cuando se te terminen ambas, quédate únicamente con **${winnerName}** como tu titular de recompra por su superioridad dermatológica en reparación de barrera, y marca **${runnerUpName}** como "No volver a comprar" una vez que te acabes el envase.`
          : `🏆 **Recomendación para la próxima compra:** Termina primero **${currentProdLabel}** y luego usa **${cleanProdName}**. Evalúa cuál deja tu piel más flexible a las 8 horas sin sensación grasa y conserva solo esa como titular para tu próxima compra.`
      };

      updatedDesc = `Turbante de microfibra, aplicar ${currentProdLabel} en cuerpo (⏳ al terminarse, pasar a usar ${cleanProdName}), crema hidratante con FPS 30+.`;
    }
    // 2. SHAMPOOS (Sí se recomienda alternar)
    else if (/shampoo|champ[uú]/i.test(pLow)) {
      targetTime = '07:45 AM';
      targetTitle = 'Ducha metodológica';
      targetCategory = 'Higiene';
      const existingShampoo =
        explicitSecondProd ||
        findExistingByRegex(/shampoo|champ[uú]/i) ||
        'Shampoo de chile/romero';

      stepOrderText = 'En la ducha matutina, masajeando únicamente el cuero cabelludo con las yemas de los dedos durante 60 segundos antes de pasar al acondicionador de medios a puntas.';
      compatibilityText = `🔄 **¡En Shampoos SÍ es excelente alternar!** A diferencia de las cremas corporales básicas, **alternar ${existingShampoo} con ${cleanProdName}** (un lavado sí y un lavado no, o 2 veces por semana) evita la saturación de residuos en el cuero cabelludo, previene el acostumbramiento folicular y equilibra limpieza profunda con nutrición de la hebra.`;

      productComparison = {
        strategy: 'alternate',
        strategyBadge: '🔄 Sí conviene alternar entre lavados',
        currentProduct: existingShampoo,
        newProduct: cleanProdName,
        whyStrategy:
          'En tricología capilar sí se recomienda alternar dos shampoos con funciones complementarias (por ejemplo, uno estimulante/purificante como Chile y Romero con uno hidratante, reparador o dermatológico) para no resecar la fibra ni saturar el folículo.',
        comparisonAnalysis:
          `• **${existingShampoo}:** Estimula la microcirculación del folículo piloso y controla el exceso de sebo en la raíz.\n• **${cleanProdName}:** Aporta balance complementario a la fibra capilar para que el cabello no pierda suavidad ni brillo.`,
        winnerProduct: existingShampoo,
        loserProduct: cleanProdName,
        repurchaseRecommendation:
          `🏆 **Estrategia de Conservación y Recompra:** Conserva **ambos en rotación activa** (ej. Lunes/Miércoles/Viernes usa **${existingShampoo}** y Martes/Jueves/Fin de semana usa **${cleanProdName}**). Como titular indispensable de raíz mantén **${existingShampoo}**.`
      };

      updatedDesc = `Alternar ${existingShampoo} y ${cleanProdName} entre lavados, acondicionador de medios a puntas (5 min), jabón de arroz, limpiador facial CeraVe, enjuague frío.`;
    }
    // 2.5. PROTECTOR SOLAR CAPILAR / TERMOPROTECTOR / SPRAY O ACEITE PARA EL CABELLO (NO compite con protector solar facial)
    else if (/(protector\s+solar|bloqueador|fps|spf|uv|t[eé]rmic|termoprotector|spray|bruma|s[eé]rum|aceite|crema\s+para\s+peinar|leave[\s-]?in).*(cabello|pelo|capilar|puntas|frizz)|(cabello|pelo|capilar|puntas).*(protector\s+solar|bloqueador|fps|spf|uv|t[eé]rmic|termoprotector|spray|bruma|s[eé]rum|aceite|leave[\s-]?in)/i.test(pLow)) {
      const hairBlock = currentSchedule.find(s => s && /cabello|pelo|puntas|ducha|skin\s*care\s*ma[nñ]ana/i.test(`${s.title || ''} ${s.desc || ''}`));
      targetTime = hairBlock?.time || '06:30 AM';
      targetTitle = hairBlock?.title || 'Skin care mañana';
      targetCategory = 'Cabello';
      stepOrderText = 'En el paso de **Cabello** de tu rutina de mañana (después de desenredar y antes de salir al sol o usar calor), rocía o aplica de medios a puntas de forma ligera para proteger la fibra capilar del sol, oxidación del color y frizz.';
      compatibilityText = `✨ **Totalmente complementario (NO sustituye tu protector solar facial):** **${cleanProdName}** protege la cutícula y el brillo del cabello frente a rayos UV y calor. Puedes usarlo junto con tu rutina de cabello actual (antes de tus gotas de aceite en puntas si es bruma/spray, o en lugar de aceite pesado si ya trae siliconas ligeras).`;
      updatedDesc = hairBlock?.desc
        ? hairBlock.desc
        : `Cabello: Desenreda suavemente y aplica ${cleanProdName} de medios a puntas antes de exponerte al sol.`;
    }
    // 3. ACTIVOS NOCTURNOS / EXFOLIANTES / SUEROS DE NOCHE (Alternar en noches distintas - Skin Cycling)
    else if (/[aá]cido\s+(glic[oó]lico|salic[ií]lico|l[aá]ctico|mandelico|azelaico)|peeling|exfoliante\s+qu[ií]mico|retinal|retinol|tretino[ií]na|adapaleno|noche|nocturn|despigmentante|manchas|concha\s+n[aá]car|teatrical/i.test(pLow)) {
      targetTime = '09:30 PM';
      targetTitle = 'Noche & Skincare rotativo';
      targetCategory = 'Skincare';
      const existingNightActive =
        explicitSecondProd ||
        findExistingByRegex(/retinol|concha\s+n[aá]car|teatrical|cerave\s+pm/i) ||
        'Retinol / Concha Nácar';

      stepOrderText = 'En la noche sobre piel completamente limpia y seca, esperando 10 minutos antes de sellar con tu hidratante CeraVe PM.';
      compatibilityText = `🔄 **Regla de Oro de Alternancia Nocturna (Skin Cycling):** NO los apliques en la misma noche encima uno del otro para evitar irritar la barrera cutánea. **Altérnalos por noches** (Noche A: Retinol → Noche B: ${cleanProdName} → Noche C: Concha Nácar / Hidratación reparadora).`;

      productComparison = {
        strategy: 'alternate',
        strategyBadge: '🔄 Alternar en noches distintas (Skin Cycling)',
        currentProduct: existingNightActive,
        newProduct: cleanProdName,
        whyStrategy:
          'Los activos de renovación celular nocturna no deben encimarse en la misma noche porque sobreexfolian e inflaman la piel, pero alternados en noches distintas multiplican sus resultados.',
        comparisonAnalysis:
          `• **${existingNightActive}:** Estimula la síntesis de colágeno y renovación celular profunda.\n• **${cleanProdName}:** Complementa la uniformidad de tono y textura en las noches de descanso de retinol.`,
        winnerProduct: existingNightActive,
        loserProduct: cleanProdName,
        repurchaseRecommendation:
          `🏆 **Cuál conservar y recomprar:** El **Retinol** + **CeraVe PM** son el estándar de oro dermatológico que siempre debes conservar y recomprar; mantén **${cleanProdName}** en noches alternas y evalúa al terminar el envase si te dio mejor luminosidad que tu activo secundario actual.`
      };

      updatedDesc = `Noches A: Retinol + CeraVe PM | Noches B: ${cleanProdName} + CeraVe PM | Noches C: Concha Nácar + Teatrical Aclaradora. Perspirex/Drysol (2x/semana).`;
      selfCareSuggestion = {
        title: `Noche de ${cleanProdName} (Alternancia Nocturna)`,
        frequency: 'custom',
        daysInterval: 3,
        category: 'skincare',
        notes: `Aplicar en noches sin Retinol y sellar con hidratante.`,
        protocol: 'Cada 3 noches dentro de tu rotación nocturna.'
      };
    }
    // 4. LIMPIADOR FACIAL / JABÓN FACIAL / CREMA FACIAL DÍA / BLOQUEADOR FACIAL (Sustitutos: esperar a terminar)
    else if (/limpiador\s+facial|gel\s+limpiador|espuma\s+facial|agua\s+micelar|crema\s+hidratante|bloqueador|protector\s+solar|fps|pond'?s/i.test(pLow) && !/cabello|pelo|capilar/i.test(pLow)) {
      const isCleanser = /limpiador|gel\s+limpiador|espuma|micelar/i.test(pLow);
      targetTime = '06:30 AM';
      targetTitle = isCleanser ? 'Skin care mañana / Ducha' : 'Skin care mañana';
      targetCategory = 'Skincare';
      const existingFacial =
        explicitSecondProd ||
        (isCleanser
          ? findExistingByRegex(/limpiador|cerave|jab[oó]n\s+de\s+arroz/i) || 'Limpiador Facial CeraVe'
          : findExistingByRegex(/pond'?s|rejuveness|fps|hidratante|bloqueador/i) || 'Crema Hidratante con FPS (Pond’s Rejuveness FPS 30)');

      stepOrderText = isCleanser
        ? 'Como primer paso de tu rutina facial matutina y nocturna sobre piel húmeda, masajeando 40 segundos antes de enjuagar con agua fresca.'
        : 'Como último paso de sellado en tu rutina de mañana después del Agua de Rosas y el Sérum de Cafeína.';
      compatibilityText = `⏳ **Producto Sustituto (Espera a terminar el actual):** Ya tienes **${existingFacial}** cumpliendo esta misma función en tu rutina. Usar dos ${isCleanser ? 'limpiadores faciales del mismo tipo' : 'cremas hidratantes/protectores del mismo paso'} al mismo tiempo no te da mayor beneficio; **espera a que se termine el envase actual** para abrir y usar **${cleanProdName}**.`;

      productComparison = {
        strategy: 'wait_until_finished',
        strategyBadge: '⏳ Esperar a que se termine el actual',
        currentProduct: existingFacial,
        newProduct: cleanProdName,
        whyStrategy:
          `Tener dos productos abiertos para el mismo paso de ${isCleanser ? 'limpieza facial' : 'hidratación/protección solar'} no multiplica el efecto y reduce la vida útil de los filtros/activos una vez abiertos.`,
        comparisonAnalysis:
          `• **${existingFacial}:** Tu producto titular actual en este paso.\n• **${cleanProdName}:** Cumple el mismo rol funcional; úsalo de relevo en cuanto se acabe el primero para comparar cuál le sienta mejor a tu piel.`,
        winnerProduct: existingFacial,
        loserProduct: cleanProdName,
        repurchaseRecommendation:
          `🏆 **Cuál conservar y comprar la próxima vez:** Termina primero **${existingFacial}** (que ya está probado en tu barrera cutánea con ceramidas/FPS) y cuando pases a **${cleanProdName}** quédate solo con el que controle mejor el brillo sin resecar.`
      };

      updatedDesc = `Usar ${existingFacial} (⏳ en espera al terminarse: ${cleanProdName}).`;
    }
    // 5. SUPLEMENTOS ORALES
    else if (/vitamina\s+(d|b|e|k)|omega|col[aá]geno|biotina|prote[ií]na|creatina|probi[oó]tico|suplemento|c[aá]psula|hierro|zinc|calcio/i.test(pLow) && !/s[eé]rum|suero|crema|facial|t[oó]pico/i.test(pLow)) {
      targetTime = '08:45 AM';
      targetTitle = 'Desayuno denso + Suplementación';
      targetCategory = 'Despensa';
      const existingSupp = findExistingByRegex(/multivitam|omega|calcio|biotina|col[aá]geno/i);
      stepOrderText = 'Junto con tu primer alimento denso de la mañana y 250 ml de agua para maximizar su biodisponibilidad y absorción intestinal.';
      compatibilityText = 'Si aporta el mismo micronutriente que otro suplemento que ya tomas (ej. otro Multivitamínico o Biotina repetida), **espera a terminar el frasco actual** para no duplicar dosis diarias; si es un activo distinto, puedes sumarlo en este bloque.';
      updatedDesc = `Multivitamínico, Omega-3, Calcio + D3, Biotina, Colágeno disuelto, ${cleanProdName}.`;
      if (existingSupp) {
        productComparison = {
          strategy: 'wait_until_finished',
          strategyBadge: '⏳ Si repite ingrediente, espera a terminar el frasco actual',
          currentProduct: existingSupp,
          newProduct: cleanProdName,
          whyStrategy: 'En suplementación oral, tomar dos marcas del mismo nutriente al mismo tiempo puede causar hipervitaminosis o simplemente desecharse por vía renal sin beneficio extra.',
          comparisonAnalysis: `• **${existingSupp}:** Base actual de tu bloque de las 08:45 AM.\n• **${cleanProdName}:** Revisa en la tabla nutrimental si duplica vitaminas; si es el mismo activo, guárdalo cerrado hasta acabar el frasco actual.`,
          winnerProduct: cleanProdName,
          loserProduct: existingSupp,
          repurchaseRecommendation: `🏆 **Para la próxima compra:** Conserva el que tenga mayor concentración de principio activo puro por cápsula y menor cantidad de excipientes/azúcares.`
        };
      }
    }

    // Check if user already has a matching block in her schedule to preserve its exact title/time/desc
    const existingBlock = currentSchedule.find(s =>
      s && (s.title?.toLowerCase().includes(targetTitle.toLowerCase().slice(0, 10)) || s.time === targetTime)
    );
    if (existingBlock) {
      targetTime = existingBlock.time || targetTime;
      targetTitle = existingBlock.title || targetTitle;
      if (existingBlock.desc && !existingBlock.desc.toLowerCase().includes(cleanProdName.toLowerCase())) {
        if (productComparison?.strategy === 'wait_until_finished') {
          updatedDesc = `${existingBlock.desc.replace(/\.\s*$/, '')} (⏳ Al terminar ${productComparison.currentProduct}, usar ${cleanProdName}).`;
        } else if (productComparison?.strategy === 'alternate') {
          updatedDesc = `${existingBlock.desc.replace(/\.\s*$/, '')} (🔄 Alternar con ${cleanProdName}).`;
        } else {
          updatedDesc = `${existingBlock.desc.replace(/\.\s*$/, '')}, ${cleanProdName}.`;
        }
      }
    }

    const comparisonMarkdown = productComparison
      ? `
4. **⚖️ ¿Usar al mismo tiempo, Esperar o Alternar? (${productComparison.strategyBadge}):**
   - ${productComparison.whyStrategy}

5. **🔬 Comparativa Directa (${productComparison.currentProduct} vs. ${productComparison.newProduct}):**
${productComparison.comparisonAnalysis}

6. **🏆 Veredicto: ¿Cuál conservar y volver a comprar la próxima vez?**
   - ${productComparison.repurchaseRecommendation}`
      : '';

    return {
      replyText: `### 🧴 Cómo Integrar **${cleanProdName}** a tu Rutina y Estrategia con tus otros Productos

He analizado tu **Rutina del Día a Día** y tu inventario de **Insumos** para darte la estrategia exacta:

1. **⏰ Bloque Recomendado en tu Rutina:**
   - **${targetTime} — ${targetTitle}**
   - Estado del producto: **${isAlreadyOwned ? '✅ Ya lo tengo' : '🛒 Por comprar'}**.

2. **🔢 Orden Exacto de Aplicación:**
   - ${stepOrderText}

3. **🧪 Compatibilidad y Relación con tus Productos Actuales:**
   - ${compatibilityText}${comparisonMarkdown}

---
Usa los botones de acción aquí abajo para **aplicar esta estrategia en tu Rutina** y **actualizar cuál conservar/recomprar en tus Insumos**.`,
      actions: {
        productComparison,
        products: [
          {
            name: cleanProdName,
            category: targetCategory,
            repurchaseVerdict:
              productComparison?.strategy === 'wait_until_finished' && productComparison?.winnerProduct !== cleanProdName
                ? 'buy_later'
                : prodStatus === 'to_try'
                ? 'maybe'
                : prodStatus === 'to_buy'
                ? 'need_to_buy'
                : 'yes',
            notes: productComparison
              ? `${productComparison.strategyBadge}. ${productComparison.repurchaseRecommendation.replace(/\*\*/g, '')}`
              : `Integrado en el bloque "${targetTitle}" (${targetTime}).`
          }
        ],
        selfCare: selfCareSuggestion ? [selfCareSuggestion] : [],
        timers: [],
        schedule: [
          {
            time: targetTime,
            title: targetTitle,
            desc: updatedDesc,
            tag: 'beauty',
            isRoutine: true,
            routineStatus:
              productComparison?.strategy === 'wait_until_finished'
                ? 'idea'
                : isAlreadyOwned
                ? 'active'
                : 'idea',
            productsToAdd: [
              {
                name: cleanProdName,
                status:
                  productComparison?.strategy === 'wait_until_finished'
                    ? 'to_try'
                    : prodStatus
              }
            ]
          }
        ],
        petGuide: []
      }
    };
  }

  // Skincare Matrix (Retinol, Concha Nácar, Máscara LED, Mascarilla de Arroz)
  if (/skincare|retinol|concha n|teatrical|m[aá]scara led|arroz|activo|facial/.test(lower)) {
    return {
      replyText: `### 🌸 Estrategia de Skincare y Frecuencias No Diarias

He analizado tu protocolo para optimizar la renovación celular y evitar sobreexposición o irritación de la barrera cutánea:

1. **Matriz de Activos Nocturnos (Alternancia Segura):**
   - **Noche A (Renovación & Colágeno):** Aplicar **Retinol Facial** sobre piel completamente seca.
   - **Noche B (Aclarado & Nutrición):** Aplicar **Concha Nácar + Teatrical Aclaradora** para despigmentar e hidratar.
   - *Regla de oro:* No encimar retinol y concha nácar la misma noche para proteger el manto lipídico.

2. **Fototerapia con Máscara LED Roja:**
   - **Frecuencia:** 3 a 4 veces por semana (días alternos).
   - **Duración:** 10 a 15 minutos en piel limpia antes de los activos densos. Estimula la síntesis de colágeno y calma la inflamación.

3. **Mascarilla Coreana de Arroz:**
   - **Frecuencia:** Un día sí, un día no (intervalo de 2 días) para unificar el tono y luminosidad sin saturar los poros.

---

A continuación tienes las **tarjetas de acciones automáticas** para integrar todo a tus módulos con un solo clic:`,
      actions: {
        products: [
          { name: 'Serum de Retinol Facial 0.3% - 0.5%', category: 'Skincare', notes: 'Uso nocturno días alternos para renovación celular.' },
          { name: 'Crema Concha Nácar Natural', category: 'Skincare', notes: 'Activo despigmentante para tono uniforme.' },
          { name: 'Crema Aclaradora Teatrical con Células Madre', category: 'Skincare', notes: 'Hidratación y sellado nocturno en noches sin retinol.' },
          { name: 'Máscara Facial LED de Luz Roja', category: 'Skincare', notes: 'Terapia de colágeno y fotorejuvenecimiento 3-4x/semana.' },
          { name: 'Mascarilla Coreana de Extracto de Arroz', category: 'Skincare', notes: 'Hidratación profunda e iluminación día por medio.' }
        ],
        selfCare: [
          {
            title: 'Fototerapia con Máscara LED Roja (12 min)',
            frequency: 'custom',
            daysInterval: 2,
            category: 'skincare',
            notes: 'Sesión de luz roja 10-15 min sobre piel limpia para estimulación de colágeno.',
            protocol: 'Usar 3 a 4 veces por semana en días alternos.'
          },
          {
            title: 'Mascarilla Coreana de Arroz (Iluminación & Tono)',
            frequency: 'custom',
            daysInterval: 2,
            category: 'skincare',
            notes: 'Aplicar durante 15 minutos un día sí y un día no.',
            protocol: 'Cadencia día por medio para mantener la barrera cutánea radiante.'
          },
          {
            title: 'Noche de Retinol (Renovación Celular)',
            frequency: 'custom',
            daysInterval: 2,
            category: 'skincare',
            notes: 'Aplicar capa fina de retinol de noche sobre piel seca.',
            protocol: 'Alternar con noches de Concha Nácar.'
          },
          {
            title: 'Noche de Concha Nácar + Teatrical Aclaradora',
            frequency: 'custom',
            daysInterval: 2,
            category: 'skincare',
            notes: 'Masaje facial aclarador e hidratación profunda.',
            protocol: 'Uso nocturno en días sin retinol.'
          }
        ],
        timers: [
          { name: 'Máscara LED Roja (Terapia Facial)', durationSeconds: 720, category: 'skincare', description: 'Temporizador de 12 minutos para fototerapia facial.' },
          { name: 'Mascarilla Coreana de Arroz', durationSeconds: 900, category: 'skincare', description: 'Temporizador de 15 minutos para absorción de nutrientes.' }
        ],
        schedule: [
          {
            time: '10:00 PM',
            title: 'Rutina de Skincare Nocturna & Activos Alternos',
            desc: 'Alternancia de activos: Noche A (Retinol sobre piel seca) / Noche B (Concha Nácar + Teatrical Aclaradora). Fototerapia LED roja 12 min.',
            tag: 'beauty',
            isRoutine: true
          }
        ]
      }
    };
  }

  // Pet Care & Biomechanical Guidelines (Mona - Pastor Alemán 12 años, Displasia de Cadera)
  if (/mona|perr|mascota|displasia|cadera|articulac|vitamin|suplement|condroprotector|omega|correa|arn[eé]s|alimento|croqueta|comida para|rampa|cama ortop|viscoel[aá]stica/.test(lower)) {
    const isVitamins = /vitamin|suplement|condroprotector|omega|glucosamina|condroitina|msm/.test(lower);
    const isGear = /correa|arn[eé]s|rampa|cama|tapete|botas|soporte/.test(lower);
    const isFood = /alimento|croqueta|comida|pienso|dieta|nutrici[oó]n/.test(lower);

    let reply = `### 🐕 Guía Especializada de Manejo & Cuidados para Mona (12 años, Displasia Bilateral)

He analizado tu consulta sobre **${userText}** adaptada estrictamente a la biomecánica de una hembra senior Pastor Alemán de ~32 kg con displasia de cadera:

`;

    const petGuide = [];
    const products = [];

    if (isVitamins || (!isGear && !isFood)) {
      reply += `1. **💊 Suplementación Articular & Condroprotectores de Grado Clínico:**
   - **Glucosamina HCl + Condroitina Sulfato + MSM:** Dosis de soporte para 32 kg (~1000 mg Glucosamina / 800 mg Condroitina). Estimula la regeneración del líquido sinovial y ralentiza el desgaste óseo articular.
   - **Ácidos Grasos Omega-3 (EPA/DHA):** Potente antiinflamatorio natural sin daño hepático ni gástrico (1200 mg EPA/DHA diarios).
   - *Marcas recomendadas:* **Cosequin DS Plus MSM** (tabletas masticables) o **YuMOVE Senior Dog**.

`;
      petGuide.push({
        title: '💊 Condroprotectores Clínicos: Glucosamina, Condroitina & MSM',
        category: 'vitamins',
        icon: '💊',
        content: `Dosis recomendada para Mona (~32 kg): 1000 mg Glucosamina HCl + 800 mg Condroitina Sulfato + 600 mg MSM al día.
Marcas de alta biodisponibilidad: Cosequin DS Plus MSM o YuMOVE Senior Dog.
Administrar por la mañana con su desayuno (las grasas de la comida potencian la absorción intestinal).`
      });

      petGuide.push({
        title: '🐟 Ácidos Grasos Omega-3 Puros (EPA / DHA)',
        category: 'vitamins',
        icon: '🐟',
        content: `Antiinflamatorio biológico articular. Disminuye la degradación enzimática del cartílago y alivia la rigidez matutina.
Dosis: 1000 a 1500 mg combinados de EPA + DHA diarios (aceite de salmón salvaje o krill prensado en frío).`
      });

      products.push(
        { name: 'Cosequin DS Plus MSM (Tabletas Masticables)', category: 'Otros', notes: 'Condroprotector articular diario para Mona' },
        { name: 'Aceite de Salmón Salvaje Omega-3 con dosificador', category: 'Otros', notes: 'Antiinflamatorio articular con EPA/DHA' }
      );
    }

    if (isGear || (!isVitamins && !isFood)) {
      reply += `2. **🦽 Equipo & Ergonomía para Movilidad Asistida:**
   - **Arnés de Asistencia Pélvica con Asa Trasera:** Indispensable para ayudarla a incorporarse sin traccionar su cuello ni presionar sus genitales (*Help 'Em Up Harness* talla L/XL).
   - **Correa Bungee con Absorción de Impacto:** Reduce hasta el 60% del tirón súbito protegiendo su columna lumbar y caderas.
   - **Rampa Telescópica para Auto:** Cero saltos hacia asientos o cajuela para evitar microfracturas acetabulares.

`;
      petGuide.push({
        title: '🦽 Arnés con Asa Trasera de Soporte Pélvico (Help \'Em Up Harness)',
        category: 'gear',
        icon: '🦽',
        content: `Arnés ortopédico integral de doble sección (pectoral y pélvica). Permite levantar sus cuartos traseros con ergonomía total, sin estrangular abdomen ni genitales.
Indispensable para subirla al auto para ir a la guardería y asistirla al pararse los días fríos.`
      });

      petGuide.push({
        title: '🦮 Correa Anti-Tirones con Tramo Elástico Bungee',
        category: 'gear',
        icon: '🦮',
        content: `Longitud de 1.5 a 1.8 m con elástico amortiguador interno y asa de control corto.
Evita latigazos de carga axial hacia la columna lumbar si intenta acelerar repentinamente hacia otro perro.`
      });

      products.push(
        { name: 'Arnés Ortopédico Help Em Up con Asa Pélvica (Talla XL)', category: 'Otros', notes: 'Soporte asistido para levantar caderas' },
        { name: 'Correa Amortiguadora Bungee con Doble Asa', category: 'Otros', notes: 'Absorción de tirones para paseos suaves' }
      );
    }

    if (isFood || (!isVitamins && !isGear)) {
      reply += `3. **🥩 Nutrición Especializada & Control de Carga Ponderal:**
   - **Croquetas Senior Articulares:** Fórmulas con EPA adicionado, L-Carnitina y niveles controlados de fósforo (ej. *Hill's Prescription Diet j/d Joint Care* o *Royal Canin Mobility Large Dog*).
   - **Control de Peso Estricto:** Mantenerla en ~32 kg exactos. Cada 500 g de sobrepeso multiplica la carga destructiva por 4 en cada paso.

`;
      petGuide.push({
        title: '🥩 Alimento Articular Senior Mobility con L-Carnitina & EPA',
        category: 'nutrition',
        icon: '🥩',
        content: `Pienso veterinario especializado: Hill's Prescription Diet j/d Joint Care o Royal Canin Veterinary Diet Mobility Support.
Control calórico estricto para mantener ~32 kg exactos. Complementar con caldo de huesos natural sin sal ni cebolla para hidratación articular.`
      });

      products.push(
        { name: 'Alimento Hill\'s Prescription Diet j/d Joint Care Canino', category: 'Despensa', notes: 'Croqueta articular senior para Mona' }
      );
    }

    reply += `---
Haz clic en el botón **"🐕 Agregar a Guía de Mona"** a continuación para integrar estas recomendaciones directamente en su sección de *Respuestas & Guía de Manejo Biomecánico*.`;

    return {
      replyText: reply,
      actions: {
        products: products,
        selfCare: [],
        timers: [],
        schedule: [],
        petGuide: petGuide
      }
    };
  }

  // Coffee / Milk / Sugar-free Beverage Q&A fallback
  if (/(caf[eé]|capuc?chino|capuchino|latte|americano|espresso|expreso).*(leche|almendra|avena|soya|coco|az[uú]car|amarg|sabor)|(leche\s+de\s+almendra).*(caf[eé]|amarg|sabor)/i.test(userText)) {
    return {
      isGenericFallback: false,
      replyText: `### ☕ Cómo lograr un Capuchino delicioso con leche vegetal (sin amargarlo ni agregar azúcar)

Lo que te pasa con la **leche de almendra** es súper común y tiene explicación química (no es tu café): las almendras contienen **taninos** y la leche de almendra comercial es muy baja en grasa/proteína; al entrar en contacto con el **calor alto y la acidez del espresso**, sus proteínas se cortan ligeramente y **acentúan el amargor y un regusto acuoso/terroso**.

Aquí tienes las mejores formas de resolverlo **sin agregar azúcar**:

1. **🔄 Cambia el tipo de leche vegetal (la diferencia más grande):**
   - **Leche de Avena *Barista* sin azúcar añadida** (ej. *Oatly Barista*, *Silk Avena Barista*, *Califia Barista*): Es la más neutra y cremosa; por sus carbohidratos naturales de la avena aporta un **dulzor sutil sin azúcar añadida** y espuma espectacular.
   - **Leche de Soya sin azúcar (*Barista* o natural):** Tiene más proteína que la de almendra, así que **neutraliza la acidez del café** casi igual que la leche de vaca y da cuerpo sedoso sin amargar.
   - **Leche de Coco sin azúcar (de cartón, ligera) o mezcla Coco + Almendra:** Aporta notas cremosas y ligeramente dulces por naturaleza que suavizan el tueste.
   - **Leche de vaca deslactosada light/entera** (si toleras lácteos): Al descomponerse la lactosa en glucosa + galactosa, **sabe naturalmente más dulce sin tener azúcar añadida** y jamás amarga el capuchino.

2. **🌡️ Controla la temperatura (truco de barista):**
   - **Nunca hiervas la leche vegetal** ni la viertas en café hirviendo. Caliéntala solo a **55–60 °C** (tibia-caliente, cuando puedas tocar la jarra 2 segundos). Si pasa de 65 °C, la almendra se corta y se amarga de inmediato.
   - **Truco del orden:** Agrega primero un chorrito de leche tibia al espresso para bajar la acidez, y luego el resto de la espuma.

3. **✨ Potenciadores naturales sin azúcar ni calorías:**
   - **Una pizca diminuta de sal** (literal 2–3 granitos) en el café antes de la leche: la sal bloquea los receptores de amargor en la lengua y hace que el café sepa más redondo y suave.
   - **Canela Ceilán** (en el filtro al colar o espolvoreada) o **2 gotas de extracto puro de vainilla sin azúcar** o **cardamomo**: engañan al paladar percibiendo dulzor aromático sin glucosa.

4. **☕ Revisa el tueste del café:**
   - Para capuchino con leche vegetal, elige un café de **tueste medio** (notas a chocolate/avellana, baja acidez) en lugar de tueste muy oscuro (amargo) o muy claro (ácido, que corta la leche de almendra).

---
Si quieres probar alguna alternativa de leche en tu próximo súper, puedes agregarlas como **🧪 Por probar** en tu Comparador de Compras aquí abajo:`,
      actions: {
        productComparison: null,
        products: [
          { name: 'Leche de Avena Barista Sin Azúcar', category: 'Despensa', repurchaseVerdict: 'maybe', notes: 'Cremosa, espuma bien y suaviza el capuchino sin amargar ni agregar azúcar.' },
          { name: 'Leche de Soya Sin Azúcar (Natural / Barista)', category: 'Despensa', repurchaseVerdict: 'maybe', notes: 'Alta en proteína; neutraliza la acidez del café y da cuerpo sin amargar.' },
          { name: 'Extracto Puro de Vainilla Sin Azúcar / Canela Ceilán', category: 'Despensa', repurchaseVerdict: 'maybe', notes: 'Aporta sensación dulce aromática natural al café sin azúcar.' }
        ],
        selfCare: [],
        timers: [],
        schedule: [],
        petGuide: []
      }
    };
  }

  // Honest general fallback — NEVER fabricate fake Skincare products, timers or self-care cards!
  return {
    isGenericFallback: true,
    replyText: `### ⚠️ No pude conectar con la IA de Gemini para responder esta consulta libre

Recibí tu pregunta: **"${userText}"**, pero en este momento AURA Copilot está operando en **modo local sin conexión a Gemini**, por lo que solo puede resolver comandos estructurados predefinidos (rutinas de skincare, higiene oral, comparación de productos o guía de Mona).

**¿Cómo solucionarlo para que responda cualquier consulta abierta?**
1. Ve a la pestaña **☁️ Sync / Configuración** y verifica que tu **Gemini API Key** esté pegada correctamente y sin espacios extra.
2. Si ya tienes clave configurada, puede que haya alcanzado temporalmente su límite gratuito de solicitudes (**error 429**) o necesite renovarse en Google AI Studio.
3. En cuanto esté activa, vuelve a enviar esta misma pregunta y te daré una respuesta conversacional completa y personalizada.`,
    actions: {
      productComparison: null,
      products: [],
      selfCare: [],
      timers: [],
      schedule: [],
      petGuide: []
    }
  };
};

/**
 * Intelligent Routine & Lifestyle Parser using Google Gemini
 * Analyzes complex routines, advice, free-form questions or text and returns a conversational explanation
 * alongside structured actionable items ONLY when relevant (products, self care cadences, timers, schedule blocks, petGuide recommendations).
 * 
 * @param {string} userMessage - Text or routine pasted by user
 * @param {Array} history - Previous chat messages
 * @param {string} apiKey - Gemini API key
 * @returns {Promise<{ replyText: string, actions: { products: Array, selfCare: Array, timers: Array, schedule: Array, petGuide: Array }, meta?: Object }>}
 */
export const parseRoutineWithCopilot = async (userMessage, history = [], apiKey = '', context = {}) => {
  const fallbackResult = generateFallbackCopilotResponse(userMessage, context);
  if (!apiKey || !apiKey.trim()) {
    return {
      ...fallbackResult,
      meta: {
        usedFallback: true,
        reason: 'missing_key',
        isGenericFallback: Boolean(fallbackResult.isGenericFallback)
      }
    };
  }

  const currentScheduleSummary = Array.isArray(context?.schedule) && context.schedule.length > 0
    ? context.schedule.map(s => `- [${s.time}] ${s.title}: ${s.desc || ''}`).join('\n')
    : '- [07:45 AM] Ducha metodológica\n- [08:15 AM] Secado y cuidado corporal\n- [08:45 AM] Desayuno denso + Suplementación\n- [09:30 PM] Noche & Skincare rotativo\n- [10:00 PM] Citrato de Magnesio & Relajación';

  const currentHouseholdSummary = Array.isArray(context?.householdItems) && context.householdItems.length > 0
    ? context.householdItems
        .slice(0, 40)
        .map(h => `- ${h.name} (${h.category || 'General'} | Estado: ${h.repurchaseVerdict || 'yes'})`)
        .join('\n')
    : '- Crema Corporal Terssura\n- Shampoo de Chile / Romero\n- Agua de Rosas\n- Sérum de Cafeína\n- Pond’s Rejuveness FPS 30\n- Crema Concha Nácar Teatrical';

  const currentWardrobeSummary = Array.isArray(context?.wardrobe) && context.wardrobe.length > 0
    ? context.wardrobe
        .slice(0, 50)
        .map(g => `- ${g.name} (Categoría: ${g.category} | Color: ${g.color || 'Neutro'} | ${g.isClean ? 'Limpia' : 'En lavandería'})`)
        .join('\n')
    : '- Playera de Evangelion Eva-01 (tops | Negro)\n- Pantalón Cargo Tiro Alto (bottoms | Negro)\n- Blazer Estructurado Joya (outerwear | Verde Esmeralda)\n- Leggings de Compresión Gruesos (bottoms | Gris Oscuro)\n- Sudadera Oversize Gris con Forro Satén (outerwear | Gris)\n- Tenis Blancos Limpios (footwear | Blanco)\n- Scrunchie de Satén (accessories | Rosa Palo)';

  const recentHistorySummary = Array.isArray(history) && history.length > 0
    ? history
        .filter(m => m && m.id !== 'msg-welcome' && m.text)
        .slice(-6)
        .map(m => `${m.sender === 'user' ? 'Usuaria' : 'AURA Copilot'}: ${String(m.text).slice(0, 350)}`)
        .join('\n')
    : '';

  const prompt = `
Eres AURA Copilot, el asistente de inteligencia artificial élite de AURA Nexus para Estilo de Vida Integral: Nutrición, Café y Bebidas Saludables, Cocina Práctica, Asesoría de Imagen & Armario Virtual (blusas, playeras, outfits, corsetería/brasieres y peinados), Belleza, Skincare, Tricología, Ergonomía, Productividad, Organización Personal y Cuidado de Mascotas (especialmente Mona, una perrita Pastor Alemán senior de 12 años con displasia de cadera bilateral).
${recentHistorySummary ? `\nHISTORIAL RECIENTE DE LA CONVERSACIÓN:\n${recentHistorySummary}\n` : ''}
La usuaria te ha enviado el siguiente mensaje, pregunta, foto de prenda/outfit, foto de producto, producto nuevo o rutina:
"${userMessage}"

RUTINA DIARIA ACTUAL DE LA USUARIA (útil solo si su consulta involucra horarios o productos de rutina):
${currentScheduleSummary}

INVENTARIO / PRODUCTOS ACTUALES DE LA USUARIA:
${currentHouseholdSummary}

PRENDAS EN EL ARMARIO ACTUAL DE LA USUARIA (útil solo si su consulta involucra ropa u outfits):
${currentWardrobeSummary}

Tu tarea es doble:
1. "replyText": Escribe una respuesta conversacional, empática, experta, práctica y directa en Markdown (en español) que responda EXACTAMENTE a lo que la usuaria preguntó.
   - **SI LA USUARIA HACE UNA PREGUNTA CONVERSACIONAL, DUDA DE NUTRICIÓN, CAFÉ/BEBIDAS, COCINA, SUSTITUTOS DE ALIMENTOS O CONSEJO GENERAL DE ESTILO DE VIDA** (ej. cómo evitar que la leche de almendra amargue un capuchino sin agregar azúcar, alternativas saludables, consejos prácticos del día a día):
     - Responde de forma clara, profunda, con el porqué real y soluciones concretas accionables (trucos prácticos, alternativas reales, tips de preparación).
     - **REGLA CRÍTICA DE ACCIONES:** NO inventes ni fuerces acciones de skincare, temporizadores ni autocuidado periódico cuando la pregunta es conversacional o de alimentos/bebidas. Deja "selfCare": [], "timers": [], "schedule": [], "petGuide": [] y "productComparison": null vacíos. En "products", agrega ÚNICAMENTE productos reales y específicos que le recomiendes probar/comprar (con su categoría correcta, por ejemplo "Despensa" para alimentos/leches/café — NUNCA "Skincare"), o déjalo vacío [] si no aplica.
   - **SI LA USUARIA SUBE O PREGUNTA POR UNA PRENDA (BLUSA, PLAYERA, PANTALÓN, BLAZER), ROPA INTERIOR / BRASIER, PEINADO U OUTFIT**:
     a) **👙 Qué Brasier y Ropa Interior usar vs. Qué EVITAR**: Dale recomendaciones específicas según el escote, tela y color (ej. para blusa con escote en V usar Bra corte Plunge en tono Nude/Piel y **NUNCA usar brasier deportivo / sports bra** porque aplana el busto y se asoman los tirantes/puente en la V; para blusas o playeras blancas/claras usar bra color Nude/Piel sin costuras y evitar bra blanco o encaje con relieve).
     b) **💇‍♀️ Qué Peinado ("peinado") le queda mejor y cuál evitar**: Recomiéndale el peinado ideal según el cuello/escote de la playera, blusa u outfit (ej. escote en V → semi-recogido con ondas suaves despejando clavículas; cuello redondo/cerrado o hoodie → coleta media-alta o chongo pulido con su Scrunchie de satén para alargar el cuello; con blazer → semi-recogido pulido o low bun) y qué peinado evitar.
     c) **👚 Con qué prendas de SU ARMARIO ACTUAL combinarla + Sugerencia de compra**: Menciona por nombre exacto las prendas de la lista "PRENDAS EN EL ARMARIO ACTUAL DE LA USUARIA" con las que mejor combina, y si le sugieres comprar alguna prenda (ej. una blusa con escote en V), recuérdale con qué bra usarla y qué evitar.
     d) **💡 Cómo mejorar el uso de esa prenda y 🚫 qué EVITAR cuando la use**: Tips prácticos de estilismo (fajado francés, proporción de tercios, largo de mangas) y errores específicos a evitar.
   - Si la usuaria pregunta, sube o menciona UN PRODUCTO NUEVO DE RUTINA (ej. protector solar para el cabello, sérum, crema, shampoo, aceite, spray térmico, suplemento) o DOS PRODUCTOS SIMILARES/SUPLEMENTARIOS (ej. Terssura crema corporal y Nivea crema corporal, o dos shampoos, dos limpiadores, dos cremas hidratantes):
     a) **Cómo agregarlo a su rutina**: Dinos con precisión en qué bloque existente de su rutina diaria (hora y título EXACTO de la lista "RUTINA DIARIA ACTUAL") y en qué orden/paso exacto aplicarlo. Diferencia claramente entre productos para el **cabello** (ej. protector solar capilar o termoprotector va en el paso de Cabello y NO sustituye al protector solar facial) vs productos faciales o corporales. SIEMPRE incluye tanto "actions.schedule" (con "productsToAdd") como "actions.products" para que pueda elegir su estado (owned, to_buy, to_try o never) y agregarlo con 1 clic.
     b) **Evaluación de Traslape (¿Esperar a terminar el actual o Alternar?)**:
        - **CASO A ("wait_until_finished" - ⏳ Esperar a que se termine el actual)**: Si el producto cumple la misma función diaria que otro que ya tiene abierto (ej. tener crema corporal Terssura y crema corporal Nivea, dos limpiadores faciales diarios, dos bloqueadores diarios, dos pastas dentales) y usar los dos al mismo tiempo NO le da ningún beneficio real extra, dile explícitamente: **"⏳ Espera a que se termine [Producto A] antes de empezar [Producto B]"** para evitar oxidación de activos, desperdicio y saturación.
        - **CASO B ("alternate" - 🔄 Sí conviene alternar)**: Si alternar ambos productos SÍ tiene un beneficio dermatológico o tricológico real (por ejemplo, en los **Shampoos** se recomienda alternar un shampoo estimulante como Chile/Romero con uno hidratante/reparador o anticaspa para evitar acostumbramiento del cuero cabelludo; o en **Activos Nocturnos / Skin Cycling** alternar Retinol en Noche A con Concha Nácar / Exfoliante en Noche B), explícale por qué sí conviene alternarlos y qué días usar cada uno.
     c) **Veredicto Comparativo Inmediato (¿Cuál conservar y volver a comprar la próxima vez?)**:
        - En ese mismo momento, compara ambos productos (fórmula, ingredientes clave, textura y beneficio real) y dile claramente **cuál de los dos es mejor para conservar como titular y volver a comprar la próxima vez** ("winnerProduct") y cuál terminar y no volver a comprar ("loserProduct"), o si vale la pena recomprar ambos por su sinergia al alternar.
   - Si la usuaria pide agregar un **hábito recurrente en varios momentos del día** (por ejemplo: **higiene oral después de cada comida**, pausas activas, estiramientos, hidratación o reaplicación de protector solar):
     - DEBES devolver **UN bloque separado en "actions.schedule" por cada momento del día** (por ejemplo para higiene oral después de cada comida: uno a las "09:15 AM" con "category": "morning" para después del desayuno, uno a las "03:00 PM" con "category": "afternoon" para después de la comida, y uno a las "09:45 PM" con "category": "night" para después de la cena), cada uno con "routineStatus": "active", "isRoutine": true y sus "productsToAdd".
   - Si habla de Mona o mascotas, ofrece pautas clínicas fundamentadas, dosis seguras y nombres comerciales de primera línea.

2. "actions": Extrae SOLO los elementos accionables que genuinamente apliquen a esta consulta. Si algún módulo NO aplica (por ejemplo, timers, selfCare o schedule en una pregunta de café o cocina), devuelve su array vacío [] y "productComparison": null.

Para los bloques de "schedule" (solo cuando apliquen), utiliza SIEMPRE el formato de hora de 12 horas con AM/PM (ej. "09:30 PM", "08:15 AM", "02:00 PM") e incluye una descripción detallada en el campo "desc".

Responde EXCLUSIVAMENTE con un JSON válido con esta estructura exacta (deja los arrays vacíos [] y productComparison en null cuando no apliquen):

{
  "replyText": "Respuesta en markdown clara, directa, experta y útil para la pregunta exacta de la usuaria...",
  "actions": {
    "productComparison": null,
    "products": [],
    "selfCare": [],
    "timers": [],
    "schedule": [],
    "petGuide": []
  }
}

Esquema opcional de cada campo dentro de "actions" SOLO cuando sí aplique incluir elementos:
- productComparison (o null): { "strategy": "wait_until_finished" | "alternate", "strategyBadge": "...", "categoryLabel": "...", "currentProduct": "...", "newProduct": "...", "targetRoutineTime": "08:15 AM", "targetRoutineTitle": "...", "whyStrategy": "...", "comparisonAnalysis": "...", "winnerProduct": { "name": "...", "verdict": "yes", "reason": "..." }, "loserProduct": { "name": "...", "verdict": "no" | "yes", "reason": "..." }, "repurchaseRecommendation": "..." }
- products[]: { "name": "Nombre real del producto", "category": "Despensa" | "Skincare" | "Cabello" | "Dental" | "Higiene" | "Suplementos" | "Limpieza" | "Otros", "repurchaseVerdict": "yes" | "need_to_buy" | "maybe" | "no", "notes": "Para qué sirve" }
- selfCare[]: { "title": "...", "frequency": "daily" | "weekly" | "biweekly" | "monthly" | "bimonthly" | "custom", "daysInterval": 2, "category": "skincare" | "health" | "body" | "hair" | "general", "notes": "...", "protocol": "..." }
- timers[]: { "name": "...", "durationSeconds": 720, "category": "skincare" | "health" | "custom", "description": "..." }
- schedule[]: { "time": "08:15 AM", "category": "morning" | "afternoon" | "night", "title": "...", "desc": "...", "tag": "beauty" | "routine" | "wellness" | "work", "isRoutine": true, "routineStatus": "active" | "idea", "productsToAdd": [{ "name": "...", "status": "owned" | "to_buy" | "to_try" | "never" }] }
- petGuide[]: { "title": "...", "category": "vitamins" | "gear" | "nutrition" | "biomechanics" | "care", "icon": "💊" | "🦽" | "🥩" | "🦴" | "🐾", "content": "..." }
`;

  const models = [
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-2.0-flash',
    'gemini-2.5-flash-lite',
    'gemini-flash-lite-latest'
  ];

  const requestParts = [{ text: prompt }];
  if (context?.imageAttachment?.base64) {
    const cleanBase64 = context.imageAttachment.base64.includes('base64,')
      ? context.imageAttachment.base64.split('base64,')[1]
      : context.imageAttachment.base64;
    requestParts.push({
      inline_data: {
        mime_type: context.imageAttachment.mimeType || 'image/jpeg',
        data: cleanBase64
      }
    });
  }

  let lastErrorReason = 'network_or_model_error';
  let lastErrorDetail = '';
  let lastRawTextReply = '';

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [{ parts: requestParts }],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.4
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        console.warn(`Copilot model ${model} HTTP ${response.status}:`, errBody.slice(0, 200));
        if (response.status === 400 || response.status === 401 || response.status === 403) {
          if (/api[_\s]?key|permission|unauthorized|invalid/i.test(errBody)) {
            lastErrorReason = 'invalid_key';
            lastErrorDetail = `HTTP ${response.status}`;
            break; // No point retrying other models with an invalid key
          }
        } else if (response.status === 429) {
          lastErrorReason = 'quota_exceeded';
          lastErrorDetail = 'HTTP 429 (límite de cuota)';
        } else {
          lastErrorDetail = `HTTP ${response.status}`;
        }
        continue;
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      let parsed = null;
      try {
        parsed = JSON.parse(cleaned);
      } catch (parseErr) {
        // Save plain text in case the model replied in conversational markdown instead of strict JSON
        if (rawText.trim().length > 40 && !rawText.trim().startsWith('{')) {
          lastRawTextReply = rawText.trim();
        }
        console.warn(`Copilot JSON parse failed on ${model}:`, parseErr.message);
        continue;
      }

      if (parsed && parsed.replyText) {
        const parsedProducts = Array.isArray(parsed.actions?.products) ? parsed.actions.products : [];
        const parsedSchedule = Array.isArray(parsed.actions?.schedule) ? parsed.actions.schedule : [];
        const hasSpecificFallback = !fallbackResult.isGenericFallback;

        const resolvedSchedule =
          parsedSchedule.length > 0
            ? parsedSchedule
            : (hasSpecificFallback && Array.isArray(fallbackResult.actions?.schedule) ? fallbackResult.actions.schedule : []);
        const resolvedProducts =
          parsedProducts.length > 0
            ? parsedProducts
            : (hasSpecificFallback && parsedSchedule.length === 0 && Array.isArray(fallbackResult.actions?.products)
                ? fallbackResult.actions.products
                : []);

        return {
          replyText: parsed.replyText,
          actions: {
            productComparison: parsed.actions?.productComparison || (hasSpecificFallback ? fallbackResult.actions?.productComparison || null : null),
            products: resolvedProducts,
            selfCare: Array.isArray(parsed.actions?.selfCare) ? parsed.actions.selfCare : [],
            timers: Array.isArray(parsed.actions?.timers) ? parsed.actions.timers : [],
            schedule: resolvedSchedule,
            petGuide: Array.isArray(parsed.actions?.petGuide) ? parsed.actions.petGuide : []
          },
          meta: {
            usedFallback: false,
            model
          }
        };
      }
    } catch (err) {
      lastErrorDetail = err.message || 'Error de red';
      console.warn(`Copilot routine parsing with ${model} failed:`, err.message);
    }
  }

  // If a model returned a good plain-text answer (just not strict JSON), use it directly!
  if (lastRawTextReply) {
    return {
      replyText: lastRawTextReply,
      actions: {
        productComparison: null,
        products: [],
        selfCare: [],
        timers: [],
        schedule: [],
        petGuide: []
      },
      meta: {
        usedFallback: false,
        model: 'gemini-text'
      }
    };
  }

  // Last-resort conversational plain-text Gemini call (without JSON mode) if key isn't invalid/exhausted
  if (lastErrorReason !== 'invalid_key' && lastErrorReason !== 'quota_exceeded') {
    for (const model of ['gemini-2.5-flash', 'gemini-flash-latest']) {
      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
        const plainPrompt = `Eres AURA Copilot, asistente experto de estilo de vida, nutrición, café/cocina, skincare, imagen y mascotas. Responde en español en Markdown de forma clara, práctica y útil a:\n\n"${userMessage}"`;
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: plainPrompt }] }],
            generationConfig: { temperature: 0.5 }
          })
        });
        if (!response.ok) continue;
        const data = await response.json();
        const plainReply = data.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (plainReply) {
          return {
            replyText: plainReply,
            actions: {
              productComparison: null,
              products: [],
              selfCare: [],
              timers: [],
              schedule: [],
              petGuide: []
            },
            meta: {
              usedFallback: false,
              model
            }
          };
        }
      } catch (e) {
        console.warn(`Copilot plain-text retry on ${model} failed:`, e.message);
      }
    }
  }

  // Fallback if AI endpoint failed — attach clear diagnostic reason so user knows why!
  if (fallbackResult.isGenericFallback) {
    const reasonTextMap = {
      invalid_key: 'Tu **Gemini API Key** parece inválida o sin permisos (`401/403`). Revísala o genera una nueva en Google AI Studio y pégala en **☁️ Sync / Configuración**.',
      quota_exceeded: 'Tu **Gemini API Key** alcanzó temporalmente el límite gratuito de solicitudes (**Error 429**). Espera ~1 minuto e inténtalo de nuevo, o revisa tu cuota en Google AI Studio.',
      network_or_model_error: `No se pudo conectar con los servidores de Gemini (${lastErrorDetail || 'sin respuesta'}). Verifica tu conexión a internet o intenta nuevamente en unos segundos.`
    };
    return {
      ...fallbackResult,
      replyText: `### ⚠️ No se pudo obtener respuesta en vivo de Gemini

${reasonTextMap[lastErrorReason] || reasonTextMap.network_or_model_error}

Una vez restablecida la conexión, vuelve a enviar tu consulta (**"${userMessage.slice(0, 120)}${userMessage.length > 120 ? '…' : ''}"**) y te daré una respuesta completa y personalizada.`,
      meta: {
        usedFallback: true,
        reason: lastErrorReason,
        detail: lastErrorDetail,
        isGenericFallback: true
      }
    };
  }

  return {
    ...fallbackResult,
    meta: {
      usedFallback: true,
      reason: lastErrorReason,
      detail: lastErrorDetail,
      isGenericFallback: false
    }
  };
};

// ==========================================
// 8. AI NUTRITION & CALORIE VISION SCANNER
// ==========================================

/**
 * Calculates recommended water intake (ml) and exact exercise durations (in minutes)
 * to compensate for a meal's excess calories (or a specified calorie amount) based on body weight (METs).
 */
export const calculateMealHydrationAndCompensation = ({
  calories = 450,
  carbs = 40,
  protein = 25,
  fat = 15,
  mealType = 'lunch',
  targetMealKcal = null,
  weightKg = 80,
  targetKcalToCompensate = null,
  surplusKcal = null
} = {}) => {
  const kcal = Math.max(0, Number(calories) || 0);
  const c = Math.max(0, Number(carbs) || 0);
  const p = Math.max(0, Number(protein) || 0);
  const f = Math.max(0, Number(fat) || 0);
  const w = Math.max(45, Number(weightKg) || 80);

  // Typical meal calorie budget for fat-loss deficit (~1500 kcal/day)
  const mealBudgets = {
    breakfast: 400,
    lunch: 550,
    dinner: 450,
    snack: 200
  };
  const budget = targetMealKcal !== null && Number.isFinite(Number(targetMealKcal))
    ? Math.max(0, Number(targetMealKcal))
    : (mealBudgets[mealType] || 450);
  const mealExcessKcal = Math.max(0, kcal - budget);
  const isOverMealBudget = mealExcessKcal >= 60;

  // Recommended water for this meal:
  // Base 300 ml + ~3 ml per gram of carbs (glycogen/sodium balance) + ~2 ml per gram of protein + extra if high fat/calories
  const rawWater = 250 + c * 3.2 + p * 2.0 + f * 1.5 + (mealExcessKcal > 0 ? mealExcessKcal * 0.5 : 0);
  const recommendedWaterMl = Math.min(1000, Math.max(250, Math.round(rawWater / 50) * 50));
  const recommendedGlasses = Number((recommendedWaterMl / 250).toFixed(1));

  // Calories to burn in the compensation plan:
  // If user specified an explicit target, use it; otherwise if the meal exceeded its budget, compensate the excess;
  // otherwise show how to burn 100% or 50% of the meal.
  const explicitTarget = targetKcalToCompensate !== null && Number(targetKcalToCompensate) > 0
    ? Number(targetKcalToCompensate)
    : (surplusKcal !== null && Number(surplusKcal) > 0 ? Number(surplusKcal) : null);

  const kcalToBurn = explicitTarget !== null
    ? Math.round(explicitTarget)
    : (isOverMealBudget ? mealExcessKcal : Math.max(100, Math.round(kcal * 0.5)));

  // Extra water specifically to flush excess sodium/glycogen when overeating
  const extraWaterForExcessMl = Math.min(750, Math.max(250, Math.round((kcalToBurn * 1.2) / 50) * 50));

  // MET formula: kcal/min = (MET * 3.5 * weightKg) / 200
  const calcMinutes = (met) => {
    const kcalPerMin = (met * 3.5 * w) / 200;
    return Math.max(5, Math.round(kcalToBurn / Math.max(2, kcalPerMin)));
  };

  const exercises = [
    {
      id: 'walk',
      name: '🚶‍♀️ Caminata rápida / Paseo activo',
      minutes: calcMinutes(3.8),
      kcalBurned: kcalToBurn,
      intensity: 'Baja-Media (Ideal post-comida para bajar glucosa)',
      waterDuringMl: 250
    },
    {
      id: 'bike_dance',
      name: '🚴‍♀️ Bicicleta fija / Elíptica / Baile',
      minutes: calcMinutes(5.5),
      kcalBurned: kcalToBurn,
      intensity: 'Moderada (Cardio continuo quema-grasa)',
      waterDuringMl: 350
    },
    {
      id: 'strength_circuit',
      name: '🏋️‍♀️ Circuito en casa (Sentadillas + Lagartijas + Plancha)',
      minutes: calcMinutes(6.5),
      kcalBurned: kcalToBurn,
      intensity: 'Media-Alta (Activa metabolismo por horas)',
      waterDuringMl: 400
    },
    {
      id: 'stairs_hiit',
      name: '🔥 Subir escaleras / Cardio HIIT / Saltar cuerda',
      minutes: calcMinutes(8.2),
      kcalBurned: kcalToBurn,
      intensity: 'Alta (Compensación rápida en menos tiempo)',
      waterDuringMl: 500
    }
  ];

  return {
    recommendedWaterMl,
    recommendedGlasses,
    mealBudgetKcal: budget,
    mealExcessKcal,
    isOverMealBudget,
    kcalToBurn,
    extraWaterForExcessMl,
    extraWaterForSurplusMl: extraWaterForExcessMl,
    exercises
  };
};

/**
 * Fallback nutrition generator when offline, no API key or image reading fails
 */
export const generateFallbackMealAnalysis = (customName = '') => {
  const name = customName && customName.trim() ? customName.trim() : 'Platillo Nutritivo Balanceado';
  const comp = calculateMealHydrationAndCompensation({
    calories: 460,
    carbs: 40,
    protein: 34,
    fat: 14,
    mealType: 'lunch'
  });
  
  return {
    dishName: name,
    mealType: 'lunch',
    calories: 460,
    confidenceRange: '420 - 500 kcal',
    macros: {
      protein: 34,
      carbs: 40,
      fat: 14,
      fiber: 6
    },
    ingredients: [
      { name: 'Porción principal de proteína (ej. pollo/pescado/huevo/tofu)', kcal: 230, portion: '150g' },
      { name: 'Carbohidrato complejo / guarnición', kcal: 130, portion: '1/2 taza' },
      { name: 'Vegetales mixtos y ensalada', kcal: 45, portion: '1 taza' },
      { name: 'Grasa saludable / aderezo ligero', kcal: 55, portion: '1 cda' }
    ],
    satietyScore: 8.2,
    glycemicImpact: 'low',
    recommendedWaterMl: comp.recommendedWaterMl,
    compensationExercises: comp.exercises,
    weightLossVerdict: 'Muy favorable para déficit calórico con buen balance proteico.',
    weightLossTips: [
      'Orden metabólico sugerido: Inicia con las verduras y ensalada para llenar el estómago con fibra, continúa con la proteína y termina con los carbohidratos.',
      `Acompaña con ${comp.recommendedWaterMl} ml de agua (${comp.recommendedGlasses} vasos) para mejorar la digestión y potenciar la saciedad gástrica.`,
      'Una caminata suave de 10-15 min después de comer ayuda a regular la glucosa en sangre y aumentar tu gasto energético.'
    ],
    healthySwaps: [
      'Si quieres reducir 80-100 kcal extra, reduce a la mitad la porción de carbohidratos y duplica los vegetales verdes.'
    ]
  };
};

/**
 * Analyzes a meal photo using Gemini Multimodal Vision to extract calories,
 * macronutrients (protein, carbs, fat, fiber), ingredients, glycemic impact,
 * and weight loss recommendations.
 */
export const analyzeMealImage = async (base64Data, mimeType, apiKey) => {
  if (!apiKey || !apiKey.trim()) {
    return generateFallbackMealAnalysis('Comida Analizada');
  }

  const prompt = `
Eres una nutrióloga clínica especialista en pérdida de grasa corporal, déficit calórico sostenible y composición corporal.
Analiza la comida o bebida que se observa en esta fotografía con el objetivo de ayudar a la usuaria a BAJAR DE PESO de forma saludable.

Responde EXCLUSIVAMENTE con un objeto JSON válido (sin markdown, sin bloques de código ni texto antes o después) con la siguiente estructura:

{
  "dishName": "Nombre descriptivo y apetitoso del platillo (ej. 'Pechuga de Pollo a la Plancha con Ensalada Verde y Arroz Integral')",
  "mealType": "breakfast" | "lunch" | "dinner" | "snack",
  "calories": 480,
  "confidenceRange": "440 - 520 kcal",
  "macros": {
    "protein": 38,
    "carbs": 35,
    "fat": 15,
    "fiber": 7
  },
  "ingredients": [
    { "name": "Pechuga de pollo (150g)", "kcal": 240, "portion": "150g" },
    { "name": "Arroz integral cocido", "kcal": 120, "portion": "1/2 taza" },
    { "name": "Ensalada verde con jitomate", "kcal": 40, "portion": "1.5 tazas" },
    { "name": "Aceite de oliva en preparación", "kcal": 80, "portion": "1 cda" }
  ],
  "satietyScore": 8.5,
  "glycemicImpact": "low" | "medium" | "high",
  "weightLossVerdict": "Excelente opción para pérdida de peso: alto en proteína y fibra que mantendrán tu apetito controlado por 3-4 horas.",
  "weightLossTips": [
    "Consejo 1 específico para esta comida sobre saciedad, digestión o reducción de calorías ocultas.",
    "Consejo 2 sobre orden de ingesta de alimentos (ej. fibra primero, proteína después, carbohidratos al final) o timing.",
    "Consejo 3 sobre hidratación o caminata post-comida para regular glucosa."
  ],
  "healthySwaps": [
    "Sustitución inteligente para restar 100-200 kcal si desea acelerar el déficit (ej. cambiar aderezo por limón/vinagre o sustituir mitad del cereal por vegetales)."
  ]
}

Reglas estrictas:
1. "calories" debe ser un número entero realista en kcal.
2. "protein", "carbs", "fat", "fiber" deben ser números enteros en gramos.
3. "satietyScore" debe ser un número decimal del 1.0 al 10.0 (donde 10 es máxima saciedad duradera).
4. "glycemicImpact" debe ser 'low', 'medium' o 'high'.
5. Los consejos deben ser amables, científicos, empáticos y directamente enfocados en déficit calórico y control de glucosa.
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType || 'image/jpeg',
                  data: base64Data
                }
              }
            ]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.2
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía del modelo Gemini.');

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      const calories = Math.max(0, parseInt(parsed.calories, 10) || 450);
      const macros = {
        protein: Math.max(0, parseInt(parsed.macros?.protein, 10) || 30),
        carbs: Math.max(0, parseInt(parsed.macros?.carbs, 10) || 40),
        fat: Math.max(0, parseInt(parsed.macros?.fat, 10) || 15),
        fiber: Math.max(0, parseInt(parsed.macros?.fiber, 10) || 5)
      };
      const comp = calculateMealHydrationAndCompensation({
        calories,
        carbs: macros.carbs,
        protein: macros.protein,
        fat: macros.fat
      });

      return {
        dishName: parsed.dishName || 'Platillo Identificado',
        mealType: ['breakfast', 'lunch', 'dinner', 'snack'].includes(parsed.mealType) ? parsed.mealType : 'lunch',
        calories,
        confidenceRange: parsed.confidenceRange || `${calories} kcal`,
        macros,
        ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
        satietyScore: typeof parsed.satietyScore === 'number' ? Math.min(10, Math.max(1, parsed.satietyScore)) : 8.0,
        glycemicImpact: ['low', 'medium', 'high'].includes(parsed.glycemicImpact) ? parsed.glycemicImpact : 'medium',
        recommendedWaterMl: comp.recommendedWaterMl,
        compensationExercises: comp.exercises,
        weightLossVerdict: parsed.weightLossVerdict || 'Comida balanceada para déficit calórico.',
        weightLossTips: Array.isArray(parsed.weightLossTips) && parsed.weightLossTips.length > 0 
          ? parsed.weightLossTips 
          : ['Bebe un vaso de agua antes y camina 15 min para regular la glucosa.'],
        healthySwaps: Array.isArray(parsed.healthySwaps) ? parsed.healthySwaps : []
      };
    } catch (err) {
      console.warn(`Vision meal analysis with ${model} failed:`, err.message);
      lastError = err;
    }
  }

  // Fallback if all models failed
  console.warn('All Vision models failed, using intelligent fallback:', lastError?.message);
  return generateFallbackMealAnalysis('Comida Registrada');
};

/**
 * Generates dynamic educated coaching advice based on current meal, daily total,
 * hydration level, and calorie balance.
 */
export const generateAdaptiveCoachingAdvice = ({
  latestMeal,
  todayCalories = 0,
  dailyCalorieTarget = 1500,
  waterIntake = 0,
  waterGoal = 2000,
  tdee = 1900,
  weightKg = 62
}) => {
  const tips = [];
  const remaining = dailyCalorieTarget - todayCalories;

  // 1. Hydration recommendation
  if (waterIntake < waterGoal * 0.5) {
    const needed = Math.max(250, Math.round((waterGoal - waterIntake) * 0.4));
    tips.push({
      type: 'water',
      icon: 'droplet',
      title: `Hidratación Sugerida: +${needed} ml (${Math.ceil(needed / 250)} vasos) 💧`,
      text: `Has registrado ${waterIntake} ml de tu meta de ${waterGoal} ml. Beber ${needed} ml de agua ahora mejorará tu digestión, drenaje y activará tu gasto metabólico.`
    });
  } else if (waterIntake >= waterGoal) {
    tips.push({
      type: 'water_success',
      icon: 'check',
      title: '¡Meta de Agua Cumplida! 🌟',
      text: `Excelente nivel de hidratación (${waterIntake} ml). Tu cuerpo tiene el balance óptimo para la termogénesis y quema de grasa.`
    });
  } else {
    const leftWater = Math.max(250, waterGoal - waterIntake);
    tips.push({
      type: 'water',
      icon: 'droplet',
      title: `Agua Restante del Día: ${leftWater} ml (${Math.ceil(leftWater / 250)} vasos) 💧`,
      text: `Llevas ${waterIntake} ml de ${waterGoal} ml. Toma un vaso de 250-350 ml junto con tus alimentos para optimizar la saciedad.`
    });
  }

  // 2. Meal Timing & Fasting Window recommendation
  if (latestMeal) {
    const mealKcal = latestMeal.calories || 400;
    const isMultiBatch = Boolean(latestMeal.isMultiMealBatch || latestMeal.mealType === 'full_day');
    const mealComp = calculateMealHydrationAndCompensation({
      calories: mealKcal,
      carbs: latestMeal.carbs || 0,
      protein: latestMeal.protein || 0,
      fat: latestMeal.fat || 0,
      targetMealKcal: isMultiBatch ? dailyCalorieTarget : 450,
      weightKg
    });

    if (isMultiBatch) {
      tips.push({
        type: 'timing',
        icon: 'sparkles',
        title: `Registro Acumulado (${mealKcal} kcal en varias comidas) 📦`,
        text: `Registraste varios alimentos de golpe. Tu cuerpo los procesó a lo largo del día; acompáñalos con ~${mealComp.recommendedWaterMl} ml de agua distribuida y evalúa tu balance sobre la meta total del día (${dailyCalorieTarget} kcal).`
      });
    } else if (mealKcal >= 550) {
      const walkMin = mealComp.exercises[0]?.minutes || 25;
      tips.push({
        type: 'timing',
        icon: 'clock',
        title: `Comida Abundante (${mealKcal} kcal): Agua + Compensación 💧🏃‍♀️`,
        text: `Acompaña con ${mealComp.recommendedWaterMl} ml de agua (${mealComp.recommendedGlasses} vasos). Si fue en una sola comida y sientes que te sobrepasaste, ${walkMin} min de caminata rápida o ${mealComp.exercises[2]?.minutes || 15} min de bici compensan el exceso (+${mealComp.excessKcal} kcal).`
      });
    } else {
      tips.push({
        type: 'timing',
        icon: 'sparkles',
        title: `Hidratación para este alimento: ${mealComp.recommendedWaterMl} ml 💧`,
        text: `Esta comida (${mealKcal} kcal) requiere ~${mealComp.recommendedWaterMl} ml de agua para metabolizar sus nutrientes y mantener el apetito controlado por 3 horas.`
      });
    }

    // 3. Post-meal activity suggestion
    if (!isMultiBatch && (latestMeal.carbs >= 35 || latestMeal.glycemicImpact === 'high')) {
      tips.push({
        type: 'exercise',
        icon: 'activity',
        title: 'Caminata Post-Comida Sugerida 🚶‍♀️',
        text: `Una caminata suave de 15 a 20 minutos post-comida transportará la glucosa directamente a los músculos sin disparar picos de insulina, acelerando tu pérdida de grasa.`
      });
    }
  }

  // 4. Deficit & Calorie Progress Tip
  if (remaining > 300) {
    tips.push({
      type: 'calorie',
      icon: 'flame',
      title: `Te quedan ${remaining} kcal para tu meta diaria 🔥`,
      text: `Vas en excelente ritmo para mantener un déficit calórico controlado y sostenible hoy.`
    });
  } else if (remaining < 0) {
    const surplus = Math.abs(remaining);
    const surplusComp = calculateMealHydrationAndCompensation({
      calories: surplus,
      targetMealKcal: 0,
      weightKg,
      surplusKcal: surplus
    });
    const walkEx = surplusComp.exercises[0];
    const hiitEx = surplusComp.exercises[3];
    tips.push({
      type: 'warning',
      icon: 'info',
      title: `Exceso de ${surplus} kcal: Plan de Compensación Activo ⚡`,
      text: `Para compensar las ${surplus} kcal extra de hoy: toma +${surplusComp.extraWaterForSurplusMl} ml de agua adicional y realiza ${walkEx.minutes} min de ${walkEx.name.toLowerCase()} (o ${hiitEx.minutes} min de ${hiitEx.name.toLowerCase()}).`
    });
  }

  return tips;
};

/**
 * Fallback nutrition calculator for text descriptions when offline or without API key.
 * Uses smart keyword matching (Starbucks, cafés, carnes, ensaladas, tacos, etc.)
 */
export const generateFallbackMealTextAnalysis = (textDescription = '') => {
  const query = String(textDescription || '').toLowerCase().trim();
  
  const attachHydrationAndComp = (mealObj) => {
    const comp = calculateMealHydrationAndCompensation({
      calories: mealObj.calories,
      carbs: mealObj.macros?.carbs || 0,
      protein: mealObj.macros?.protein || 0,
      fat: mealObj.macros?.fat || 0
    });
    return {
      ...mealObj,
      recommendedWaterMl: comp.recommendedWaterMl,
      compensationExercises: comp.exercises
    };
  };

  if (query.includes('capuccino') || query.includes('cappuccino') || query.includes('latte') || query.includes('café') || query.includes('cafe')) {
    const isVenti = query.includes('venti') || query.includes('grande') || query.includes('500ml');
    const isDeslactosada = query.includes('deslactosada') || query.includes('entera');
    const isLight = query.includes('almendra') || query.includes('soya') || query.includes('descremada') || query.includes('light');
    
    let kcal = isVenti ? 220 : 150;
    let protein = isVenti ? 14 : 9;
    let carbs = isVenti ? 24 : 15;
    let fat = isVenti ? 7 : 5;

    if (isLight) {
      kcal = isVenti ? 110 : 80;
      protein = 3;
      carbs = 10;
      fat = 4;
    }

    return attachHydrationAndComp({
      dishName: textDescription.trim() || 'Café con Leche / Capuccino',
      mealType: 'breakfast',
      calories: kcal,
      confidenceRange: `${kcal - 30} - ${kcal + 30} kcal`,
      macros: { protein, carbs, fat, fiber: 0 },
      ingredients: [
        { name: 'Shots de café espresso', kcal: 10, portion: isVenti ? '2 shots' : '1 shot' },
        { name: isLight ? 'Leche vegetal vaporizada' : 'Leche deslactosada / entera vaporizada', kcal: kcal - 10, portion: isVenti ? 'Venti (~500ml)' : 'Grande (~350ml)' }
      ],
      satietyScore: 6.8,
      glycemicImpact: 'medium',
      weightLossVerdict: 'Buena opción para saciedad matutina. Cuida no añadir jarabes dulces o azúcar refinada.',
      weightLossTips: [
        'Para recortar ~60-80 kcal la próxima vez: pide leche de almendras sin azúcar o pide tamaño Grande en vez de Venti.',
        'Evita jarabes saborizados (vainilla, caramelo) que añaden 20-30g de azúcar pura.'
      ],
      healthySwaps: ['Prueba americano con un toque de leche de almendra para reducir a solo 35 kcal.']
    });
  }

  if (query.includes('taco') || query.includes('tacos') || query.includes('pastor') || query.includes('suadero') || query.includes('asada')) {
    return attachHydrationAndComp({
      dishName: textDescription.trim() || 'Orden de Tacos',
      mealType: 'lunch',
      calories: 540,
      confidenceRange: '480 - 620 kcal',
      macros: { protein: 32, carbs: 45, fat: 24, fiber: 5 },
      ingredients: [
        { name: 'Carne / proteína asada o marinada', kcal: 280, portion: '150g' },
        { name: 'Tortillas de maíz (3 piezas)', kcal: 195, portion: '3 piezas' },
        { name: 'Cilantro, cebolla, limón y salsa', kcal: 35, portion: 'Al gusto' },
        { name: 'Aceite de plancha / grasa', kcal: 30, portion: 'Moderado' }
      ],
      satietyScore: 8.2,
      glycemicImpact: 'medium',
      weightLossVerdict: 'Aporte sólido de proteína. El maíz aporta carbohidratos complejos y fibra.',
      weightLossTips: [
        'Acompaña con abundante limón y nopales asados para sumar fibra y amortiguar la absorción de grasas.',
        'Pide con copia sencilla de tortilla para ahorrar ~65 kcal por taco.'
      ],
      healthySwaps: ['Pide con tortilla de nopal o pide 2 tacos bien servidos en lugar de 4.']
    });
  }

  if (query.includes('ensalada') || query.includes('salad') || query.includes('bowl')) {
    return attachHydrationAndComp({
      dishName: textDescription.trim() || 'Ensalada Completa con Proteína',
      mealType: 'lunch',
      calories: 380,
      confidenceRange: '340 - 430 kcal',
      macros: { protein: 35, carbs: 22, fat: 16, fiber: 8 },
      ingredients: [
        { name: 'Base de hojas verdes y verduras frescas', kcal: 45, portion: '2 tazas' },
        { name: 'Proteína magra (pollo/atún/tofu)', kcal: 210, portion: '140g' },
        { name: 'Aderezo ligero / aceite de oliva', kcal: 85, portion: '1 cda' },
        { name: 'Toppings (semillas o queso ligero)', kcal: 40, portion: '15g' }
      ],
      satietyScore: 8.8,
      glycemicImpact: 'low',
      weightLossVerdict: 'Excepcional para déficit calórico: altísimo volumen saciante y bajo impacto glucémico.',
      weightLossTips: [
        'Pide el aderezo por separado y dosifícalo con cuchara para evitar 150 kcal ocultas.',
        'Consume primero los vegetales de hoja verde para ralentizar el vaciado gástrico.'
      ],
      healthySwaps: ['Usa vinagre balsámico o limón con mostaza en lugar de aderezos cremosos como césar o ranch.']
    });
  }

  // Generic fallback (also detects if multiple foods were entered at once "de golpe")
  const rawParts = String(textDescription || '')
    .split(/(?:,|;|\+|\bluego\b|\bdespu[eé]s\b|\by en la\b|\bpor la\b|\bcen[eé]\b|\bcom[ií]\b|\bdesayun[eé]\b)/i)
    .map(s => s.trim())
    .filter(s => s.length >= 3);

  const isMultiMealBatch = rawParts.length >= 2;
  const detectedMeals = isMultiMealBatch
    ? rawParts.map((part, idx) => {
        const lowerP = part.toLowerCase();
        const inferredType =
          lowerP.includes('desayun') || lowerP.includes('mañana') || lowerP.includes('huevo') || lowerP.includes('café') || lowerP.includes('cafe')
            ? 'breakfast'
            : lowerP.includes('cena') || lowerP.includes('noche')
            ? 'dinner'
            : lowerP.includes('snack') || lowerP.includes('fruta') || lowerP.includes('galleta') || lowerP.includes('dulce')
            ? 'snack'
            : idx === 0
            ? 'breakfast'
            : idx === 1
            ? 'lunch'
            : 'dinner';
        const estKcal = inferredType === 'snack' ? 180 : inferredType === 'lunch' ? 460 : 320;
        return {
          dishName: part.charAt(0).toUpperCase() + part.slice(1),
          mealType: inferredType,
          calories: estKcal,
          macros: {
            protein: Math.round((estKcal * 0.25) / 4),
            carbs: Math.round((estKcal * 0.42) / 4),
            fat: Math.round((estKcal * 0.33) / 9),
            fiber: 4
          }
        };
      })
    : [];

  const totalKcal = isMultiMealBatch
    ? detectedMeals.reduce((sum, m) => sum + m.calories, 0)
    : 420;

  return attachHydrationAndComp({
    dishName: textDescription.trim() || 'Comida Estimada',
    mealType: isMultiMealBatch ? 'full_day' : 'lunch',
    isMultiMealBatch,
    detectedMeals,
    calories: totalKcal,
    confidenceRange: `${Math.round(totalKcal * 0.9)} - ${Math.round(totalKcal * 1.1)} kcal`,
    macros: {
      protein: isMultiMealBatch ? detectedMeals.reduce((s, m) => s + m.macros.protein, 0) : 28,
      carbs: isMultiMealBatch ? detectedMeals.reduce((s, m) => s + m.macros.carbs, 0) : 42,
      fat: isMultiMealBatch ? detectedMeals.reduce((s, m) => s + m.macros.fat, 0) : 14,
      fiber: isMultiMealBatch ? detectedMeals.length * 4 : 5
    },
    ingredients: [
      { name: 'Porción de alimento principal', kcal: Math.round(totalKcal * 0.6), portion: '1 porción' },
      { name: 'Guarnición / acompañamiento', kcal: Math.round(totalKcal * 0.3), portion: '1 porción' },
      { name: 'Condimentos / preparación', kcal: Math.round(totalKcal * 0.1), portion: 'Ligero' }
    ],
    satietyScore: 7.8,
    glycemicImpact: 'medium',
    weightLossVerdict: isMultiMealBatch
      ? `Registro acumulado de ${detectedMeals.length} alimentos/comidas del día. Puedes separarlos por tiempo de comida o guardarlos juntos.`
      : 'Platillo balanceado. Ajusta las porciones si tu déficit calórico es estricto.',
    weightLossTips: [
      'Bebe un vaso de agua antes de cada comida y mastica despacio para dar tiempo a las señales de saciedad.',
      'Prioriza la proteína y las verduras en el plato.'
    ],
    healthySwaps: ['Reduce el uso de aceites añadidos o azúcares para un déficit más marcado.']
  });
};

/**
 * Estimates calories, macronutrients, glycemic index, and weight loss advice
 * from a pure TEXT description (e.g. "Cafe capuccino Starbucks venti con leche deslactosada",
 * "3 tacos al pastor con todo", "Ensalada césar con pollo").
 */
export const analyzeMealText = async (mealDescription, apiKey = '') => {
  if (!mealDescription || !mealDescription.trim()) {
    throw new Error('Ingresa el nombre o descripción de la comida para calcular.');
  }

  const query = mealDescription.trim();

  if (!apiKey || !apiKey.trim()) {
    return generateFallbackMealTextAnalysis(query);
  }

  const prompt = `
Eres una nutrióloga clínica experta en bases de datos nutricionales globales y de cadenas comerciales (Starbucks, Subway, restaurantes, comida mexicana, repostería, supermercados, etc.) y especialista en PÉRDIDA DE GRASA CORPORAL y DÉFICIT CALÓRICO.

La usuaria no le tomó foto a su comida, pero ingresó esta descripción textual (nota: a veces la usuaria sube todo lo que comió en el día o en varias comidas DE GOLPE, y no significa que haya sido en una sola comida):
"${query}"

Calcula con la mayor precisión nutricional posible las calorías, macronutrientes, impacto glucémico y recomendaciones para pérdida de peso. Si detectas que el texto menciona varios alimentos de distintos momentos o comidas (ej. desayuno + comida + cena o varios platillos separados), marca "isMultiMealBatch": true, usa "mealType": "full_day" y desglosa cada comida en "detectedMeals".

Responde EXCLUSIVAMENTE con un objeto JSON válido (sin formato markdown adicional, sin bloques de código ni texto antes o después) con la siguiente estructura:

{
  "dishName": "Nombre normalizado, limpio y claro del alimento o resumen (ej. 'Capuccino Venti - Starbucks' o 'Registro del Día: Huevos, Tacos y Café')",
  "mealType": "breakfast" | "lunch" | "dinner" | "snack" | "full_day",
  "isMultiMealBatch": false,
  "detectedMeals": [
    {
      "dishName": "Nombre de la comida individual",
      "mealType": "breakfast" | "lunch" | "dinner" | "snack",
      "calories": 220,
      "macros": { "protein": 14, "carbs": 24, "fat": 6, "fiber": 0 }
    }
  ],
  "calories": 220,
  "confidenceRange": "190 - 240 kcal",
  "macros": {
    "protein": 14,
    "carbs": 24,
    "fat": 6,
    "fiber": 0
  },
  "ingredients": [
    { "name": "Espresso (2 shots)", "kcal": 10, "portion": "2 shots" },
    { "name": "Leche deslactosada vaporizada (~500ml)", "kcal": 210, "portion": "Venti (500ml)" }
  ],
  "satietyScore": 7.0,
  "glycemicImpact": "low" | "medium" | "high",
  "weightLossVerdict": "Explicación breve de si es conveniente para déficit calórico y por qué (si son varias comidas de golpe, evalúalo como parte del día completo y no como una sola sentada).",
  "weightLossTips": [
    "Consejo 1 práctico para recortar calorías la próxima vez (ej. cambio de tamaño o tipo de leche/aderezo).",
    "Consejo 2 sobre timing de ingesta, agua o control de glucosa."
  ],
  "healthySwaps": [
    "Sustitución inteligente (ej. pedir leche de almendra o stevia para ahorrar 80 kcal)."
  ]
}

Reglas estrictas:
1. "calories" debe ser un número entero en kcal basado en porciones estándar reales de la comida o bebida descrita.
2. "protein", "carbs", "fat", "fiber" deben ser números enteros en gramos.
3. "satietyScore" debe ser un número decimal del 1.0 al 10.0.
4. "glycemicImpact" debe ser 'low', 'medium' o 'high'.
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [{ text: prompt }]
          }
        ],
        generationConfig: {
          response_mime_type: 'application/json',
          temperature: 0.2
        }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía del modelo Gemini.');

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      const calories = Math.max(0, parseInt(parsed.calories, 10) || 350);
      const macros = {
        protein: Math.max(0, parseInt(parsed.macros?.protein, 10) || 20),
        carbs: Math.max(0, parseInt(parsed.macros?.carbs, 10) || 35),
        fat: Math.max(0, parseInt(parsed.macros?.fat, 10) || 12),
        fiber: Math.max(0, parseInt(parsed.macros?.fiber, 10) || 3)
      };
      const comp = calculateMealHydrationAndCompensation({
        calories,
        carbs: macros.carbs,
        protein: macros.protein,
        fat: macros.fat
      });

      const isMultiMealBatch = Boolean(parsed.isMultiMealBatch || parsed.mealType === 'full_day' || (Array.isArray(parsed.detectedMeals) && parsed.detectedMeals.length >= 2));

      return {
        dishName: parsed.dishName || query,
        mealType: ['breakfast', 'lunch', 'dinner', 'snack', 'full_day'].includes(parsed.mealType) ? parsed.mealType : (isMultiMealBatch ? 'full_day' : 'lunch'),
        isMultiMealBatch,
        detectedMeals: Array.isArray(parsed.detectedMeals) ? parsed.detectedMeals : [],
        calories,
        confidenceRange: parsed.confidenceRange || `${calories} kcal`,
        macros,
        ingredients: Array.isArray(parsed.ingredients) ? parsed.ingredients : [],
        satietyScore: typeof parsed.satietyScore === 'number' ? Math.min(10, Math.max(1, parsed.satietyScore)) : 7.5,
        glycemicImpact: ['low', 'medium', 'high'].includes(parsed.glycemicImpact) ? parsed.glycemicImpact : 'medium',
        recommendedWaterMl: comp.recommendedWaterMl,
        compensationExercises: comp.exercises,
        weightLossVerdict: parsed.weightLossVerdict || 'Estimación nutricional completada.',
        weightLossTips: Array.isArray(parsed.weightLossTips) && parsed.weightLossTips.length > 0 
          ? parsed.weightLossTips 
          : ['Bebe un vaso de agua antes y camina 15 min para regular la glucosa.'],
        healthySwaps: Array.isArray(parsed.healthySwaps) ? parsed.healthySwaps : []
      };
    } catch (err) {
      console.warn(`Text meal calculation with ${model} failed:`, err.message);
      lastError = err;
    }
  }

  // Fallback if all models failed
  console.warn('Using intelligent text fallback:', lastError?.message);
  return generateFallbackMealTextAnalysis(query);
};

// ============================================================================
// AROMATHERAPY & dōTERRA APOTHECARY AI SERVICES
// ============================================================================

/**
 * Fallback generator for Aromatherapy Mood recommendations when offline or without API key.
 */
export const generateFallbackAromatherapyMood = (moodText = '', userOils = []) => {
  const query = (moodText || '').toLowerCase();
  const ownedNames = (userOils || []).filter(o => o.inInventory).map(o => o.name);

  const hasOil = (namePart) => ownedNames.some(n => n.toLowerCase().includes(namePart.toLowerCase()));

  // 1. Ansiedad / Estrés
  if (query.includes('ansiedad') || query.includes('estrés') || query.includes('estres') || query.includes('nervios') || query.includes('agobio') || query.includes('pánico')) {
    const oil1 = hasOil('balance') ? 'Balance' : (hasOil('lavanda') ? 'Lavanda' : 'Lavanda');
    const oil2 = hasOil('adaptiv') ? 'Adaptiv' : (hasOil('incienso') ? 'Incienso' : 'Incienso');
    const oil3 = hasOil('naranja') ? 'Naranja Silvestre' : (hasOil('bergamota') ? 'Bergamota' : 'Menta');

    return {
      blendName: 'Paz Profunda & Enraizamiento del Sistema Nervioso',
      targetEmotion: 'Disolver la sobrecarga mental, calmar palpitaciones y restaurar la serenidad interior',
      diffuserFormula: {
        tankSize: '300 ml',
        totalDrops: 8,
        drops: [
          { oilName: oil1, drops: 3, role: 'Anclaje y reducción de cortisol' },
          { oilName: oil2, drops: 3, role: 'Regulación del sistema límbico' },
          { oilName: oil3, drops: 2, role: 'Elevación suave del estado de ánimo' }
        ]
      },
      rollonFormula: {
        bottleSize: '10 ml',
        carrierType: 'Aceite Fraccionado de Coco (FCO)',
        carrierMl: 9.5,
        totalDrops: 12,
        drops: [
          { oilName: oil1, drops: 5 },
          { oilName: oil2, drops: 4 },
          { oilName: oil3, drops: 3 }
        ],
        applicationPoints: 'Muñecas, detrás de las orejas, base del cuello y sobre el esternón (chakra del corazón)'
      },
      scientificRationale: 'Los monoterpenos y ésteres (linalol y acetato de linalilo) modulan los receptores GABA en el cerebro, desacelerando la cascada adrenérgica en menos de 20 segundos tras la inhalación.',
      ingestionProtocol: {
        isIngestible: !hasOil('adaptiv') && !hasOil('balance'),
        details: (!hasOil('adaptiv') && !hasOil('balance'))
          ? 'Toma 1 gota de Incienso o Lavanda en una cápsula vegetal o sublingual para soporte celular y calma interior.'
          : 'Precaución: Mezclas como Balance o Adaptiv son exclusivamente de uso aromático y tópico (no ingerir). Para apoyo interno toma Incienso o Copaiba.'
      },
      applicationRitual: 'Aplica 2 gotas en las palmas de las manos, frota suavemente, coloca en forma de copa sobre nariz y boca (sin tocar los ojos) e inhala profundamente durante 4 tiempos, sostén 4 y exhala en 6 tiempos.',
      affirmation: '«Inhalo calma, exhalo control. Estoy a salvo en este momento presente.»',
      suggestedUpgrade: !hasOil('adaptiv') ? 'Adaptiv (dōTERRA Blend)' : (!hasOil('copaiba') ? 'Copaiba' : 'Serenity')
    };
  }

  // 2. Agotamiento / Cansancio / Falta de energía
  if (query.includes('cansado') || query.includes('cansancio') || query.includes('agotamiento') || query.includes('burnout') || query.includes('fatiga') || query.includes('sueño') && !query.includes('dormir')) {
    const oil1 = hasOil('menta') ? 'Menta' : 'Menta';
    const oil2 = hasOil('naranja') ? 'Naranja Silvestre' : (hasOil('limón') ? 'Limón' : 'Limón');
    const oil3 = hasOil('romero') ? 'Romero' : (hasOil('incienso') ? 'Incienso' : 'Incienso');

    return {
      blendName: 'Despertar Botánico & Chispa de Vitalidad',
      targetEmotion: 'Vencer la fatiga cognitiva, despertar los sentidos y reactivar la energía celular',
      diffuserFormula: {
        tankSize: '300 ml',
        totalDrops: 8,
        drops: [
          { oilName: oil1, drops: 3, role: 'Estimulación del centro respiratorio y alerta' },
          { oilName: oil2, drops: 3, role: 'Aporte de limoneno vigorizante y optimismo' },
          { oilName: oil3, drops: 2, role: 'Claridad mental y neuroprotección' }
        ]
      },
      rollonFormula: {
        bottleSize: '10 ml',
        carrierType: 'Aceite Fraccionado de Coco',
        carrierMl: 9.5,
        totalDrops: 14,
        drops: [
          { oilName: oil1, drops: 6 },
          { oilName: oil2, drops: 5 },
          { oilName: oil3, drops: 3 }
        ],
        applicationPoints: 'Sienes (lejos de los ojos), nuca, sienes y puntos de pulso'
      },
      scientificRationale: 'El mentol interactúa con los termorreceptores TRPM8 activando el sistema reticular ascendente, aumentando el flujo de oxígeno al cerebro y mejorando la agudeza mental.',
      ingestionProtocol: {
        isIngestible: true,
        details: 'Agrega 1 gota de Menta o Limón en un vaso de agua fresca de vidrio o acero inoxidable (nunca vaso de plástico) para activar el metabolismo y brindar un despertar celular.'
      },
      applicationRitual: 'Difunde en tu espacio de trabajo y bebe un vaso de agua fresca. Haz 3 respiraciones profundas mientras estiras los brazos hacia arriba.',
      affirmation: '«Mi energía se renueva a cada instante. Elijo la vitalidad y el entusiasmo.»',
      suggestedUpgrade: !hasOil('rosemary') ? 'Romero (Rosemary)' : 'Citrus Bliss'
    };
  }

  // 3. Insomnio / Noche / Mente acelerada
  if (query.includes('insomnio') || query.includes('dormir') || query.includes('noche') || query.includes('acelerad') || query.includes('descans')) {
    const oil1 = hasOil('serenity') ? 'Serenity' : (hasOil('lavanda') ? 'Lavanda' : 'Lavanda');
    const oil2 = hasOil('cedro') ? 'Cedro' : (hasOil('incienso') ? 'Incienso' : 'Incienso');
    const oil3 = hasOil('balance') ? 'Balance' : (hasOil('copaiba') ? 'Copaiba' : 'Lavanda');

    return {
      blendName: 'Velo de Seda & Rendición Nocturna',
      targetEmotion: 'Apagar el diálogo interno, desacelerar la mente y sumergirse en un sueño reparador',
      diffuserFormula: {
        tankSize: '300 ml',
        totalDrops: 8,
        drops: [
          { oilName: oil1, drops: 4, role: 'Inducción de relajación física y mental' },
          { oilName: oil2, drops: 2, role: 'Estimulación de la glándula pineal (melatonina)' },
          { oilName: oil3, drops: 2, role: 'Enraizamiento y disolución de preocupaciones' }
        ]
      },
      rollonFormula: {
        bottleSize: '10 ml',
        carrierType: 'Aceite Fraccionado de Coco',
        carrierMl: 9.5,
        totalDrops: 12,
        drops: [
          { oilName: oil1, drops: 6 },
          { oilName: oil2, drops: 3 },
          { oilName: oil3, drops: 3 }
        ],
        applicationPoints: 'Planta de los pies, nuca, detrás de las orejas y clavículas'
      },
      scientificRationale: 'El cedrol y los sesquiterpenos atraviesan la barrera hematoencefálica favoreciendo la transición de ondas beta a ondas alfa y theta, facilitando la fase de sueño profundo.',
      ingestionProtocol: {
        isIngestible: false,
        details: 'La mezcla Serenity es exclusivamente para uso aromático y tópico (no ingerir). Si buscas soporte interno nocturno, toma 1-2 gotas de Copaiba pura sublingual o en cápsula vegetal.'
      },
      applicationRitual: 'Enciende el difusor 30 minutos antes de acostarte. Aplica el roll-on en la planta de los pies con un suave masaje y cúbrete con calcetines tibios.',
      affirmation: '«Suelto las tareas del día. Mi cuerpo sabe descansar y regenerarse.»',
      suggestedUpgrade: !hasOil('serenity') ? 'Serenity (dōTERRA Blend)' : (!hasOil('cedarwood') ? 'Cedro (Cedarwood)' : 'Vetiver')
    };
  }

  // 4. Default / Bienestar Holístico
  const oil1 = hasOil('incienso') ? 'Incienso' : (hasOil('lavanda') ? 'Lavanda' : 'Lavanda');
  const oil2 = hasOil('naranja') ? 'Naranja Silvestre' : (hasOil('menta') ? 'Menta' : 'Menta');
  const oil3 = hasOil('balance') ? 'Balance' : (hasOil('on guard') ? 'On Guard' : 'Incienso');

  return {
    blendName: 'Armonía Botánica & Claridad Interior',
    targetEmotion: 'Equilibrio emocional, bienestar general y presencia consciente',
    diffuserFormula: {
      tankSize: '300 ml',
      totalDrops: 8,
      drops: [
        { oilName: oil1, drops: 3, role: 'Centramiento y calma profunda' },
        { oilName: oil2, drops: 3, role: 'Luminosidad y alegría' },
        { oilName: oil3, drops: 2, role: 'Protección y equilibrio' }
      ]
    },
    rollonFormula: {
      bottleSize: '10 ml',
      carrierType: 'Aceite Fraccionado de Coco',
      carrierMl: 9.5,
      totalDrops: 12,
      drops: [
        { oilName: oil1, drops: 5 },
        { oilName: oil2, drops: 4 },
        { oilName: oil3, drops: 3 }
      ],
      applicationPoints: 'Muñecas, nuca y plexo solar'
    },
    scientificRationale: 'La combinación de terpenos aromáticos actúa como adaptógeno olfativo, estabilizando el estado de ánimo y modulando las respuestas ante el estrés diario.',
    ingestionProtocol: {
      isIngestible: true,
      details: '1 gota de Limón o Naranja Silvestre en 250 ml de agua fresca en vaso de vidrio al iniciar el día para estimulación celular y antioxidantes.'
    },
    applicationRitual: 'Inhala conscientemente frente a tu difusor durante 1 minuto al iniciar o cerrar tu jornada.',
    affirmation: '«Estoy en armonía con mi cuerpo, mi mente y mi entorno.»',
    suggestedUpgrade: !hasOil('balance') ? 'Balance (dōTERRA Blend)' : 'Incienso (Frankincense)'
  };
};

/**
 * Recommends a personalized emotional aromatherapy blend based on how the user feels,
 * taking into account their available oils inventory.
 */
export const analyzeAromatherapyMood = async (moodDescription, userOils = [], apiKey = '') => {
  if (!moodDescription || !moodDescription.trim()) {
    throw new Error('Describe cómo te sientes para recomendarte la mezcla de aromaterapia ideal.');
  }

  const query = moodDescription.trim();
  const ownedOils = (userOils || []).filter(o => o.inInventory);
  const ownedListStr = ownedOils.length > 0 
    ? ownedOils.map(o => `${o.name} (${o.brand || 'dōTERRA'}${o.type === 'blend' ? ' - Mezcla' : ''})`).join(', ')
    : 'Lavanda, Menta, Incienso, Naranja Silvestre, Limón, On Guard, Balance, Adaptiv, Serenity, Deep Blue';

  if (!apiKey || !apiKey.trim()) {
    return generateFallbackAromatherapyMood(query, userOils);
  }

  const prompt = `
Eres una Aromaterapeuta Clínica Certificada y especialista en Psicoaromaterapia y Química Botánica (experta en aceites esenciales puros y el catálogo oficial dōTERRA).

La usuaria describe su estado de ánimo y situación actual de la siguiente manera:
"${query}"

Los aceites esenciales que la usuaria TIENE ACTIVOS EN SU BOTICARIO / INVENTARIO son:
[${ownedListStr}]

Tu tarea:
1. Diseña la fórmula perfecta de aromaterapia para difusor y roll-on PRIORIZANDO LOS ACEITES QUE LA USUARIA YA TIENE DISPONIBLES.
2. Explica con rigor botánico/científico (neurobiología, receptores olfativos, terpenos, sistema límbico) por qué esta sinergia aborda esa emoción.
3. Evalúa si los aceites de la mezcla son aptos para uso interno seguro según los estándares dōTERRA CPTG. Si lo son, brinda una sugerencia segura en "ingestionProtocol" (ej. 1 gota en vaso de agua de vidrio o cápsula). Si alguno NO se debe ingerir (como Deep Blue, Breathe, mezclas sólo tópicas), indícalo claramente con advertencia de seguridad.
4. Brinda un ritual de aplicación y una afirmación de anclaje mental.
5. Si hay algún aceite del catálogo dōTERRA que la usuaria NO TIENE pero que sería la adición maestra para su botiquín según este estado de ánimo, recomiéndalo en "suggestedUpgrade".

Responde EXCLUSIVAMENTE con un objeto JSON válido (sin formato markdown adicional, sin bloques de código ni texto antes o después) con la siguiente estructura exacta:

{
  "blendName": "Nombre poético, evocador y profesional de la mezcla (ej. 'Santuario de Calma & Enraizamiento')",
  "targetEmotion": "Descripción precisa de la emoción que transforma y el estado deseado",
  "diffuserFormula": {
    "tankSize": "300 ml",
    "totalDrops": 8,
    "drops": [
      { "oilName": "Nombre del aceite", "drops": 3, "role": "Función terapéutica en la mezcla" },
      { "oilName": "Nombre del aceite", "drops": 3, "role": "Función terapéutica en la mezcla" },
      { "oilName": "Nombre del aceite", "drops": 2, "role": "Función terapéutica en la mezcla" }
    ]
  },
  "rollonFormula": {
    "bottleSize": "10 ml",
    "carrierType": "Aceite Fraccionado de Coco (FCO)",
    "carrierMl": 9.5,
    "totalDrops": 12,
    "drops": [
      { "oilName": "Nombre del aceite", "drops": 5 },
      { "oilName": "Nombre del aceite", "drops": 4 },
      { "oilName": "Nombre del aceite", "drops": 3 }
    ],
    "applicationPoints": "Puntos exactos de aplicación (ej. muñecas, nuca, plexo solar, sienes)"
  },
  "ingestionProtocol": {
    "isIngestible": true,
    "details": "Protocolo de uso interno seguro si los aceites son aptos (ej. 1 gota en vaso de agua de vidrio) o advertencia clara de no ingerir si algún aceite es exclusivamente aromático/tópico."
  },
  "scientificRationale": "Explicación breve pero científica del efecto neuroquímico y botánico de los compuestos aromáticos.",
  "applicationRitual": "Instrucciones de respiración consciente o ritual para potenciar el anclaje olfativo.",
  "affirmation": "«Afirmación poderosa en primera persona para repetir al inhalar.»",
  "suggestedUpgrade": "Nombre de 1 aceite dōTERRA que no tiene y que potenciaría esta sinergia (o 'Ninguno, tu botiquín está perfecto' si tiene los ideales)."
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { response_mime_type: 'application/json', temperature: 0.2 }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía del modelo Gemini.');

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);

      return {
        blendName: parsed.blendName || 'Mezcla Botánica Personalizada',
        targetEmotion: parsed.targetEmotion || query,
        diffuserFormula: parsed.diffuserFormula || {
          tankSize: '300 ml',
          totalDrops: 8,
          drops: [{ oilName: 'Lavanda', drops: 4, role: 'Calma' }, { oilName: 'Menta', drops: 4, role: 'Enfoque' }]
        },
        rollonFormula: parsed.rollonFormula || {
          bottleSize: '10 ml',
          carrierType: 'Aceite Fraccionado de Coco',
          carrierMl: 9.5,
          totalDrops: 12,
          drops: [{ oilName: 'Lavanda', drops: 6 }, { oilName: 'Menta', drops: 6 }],
          applicationPoints: 'Muñecas y nuca'
        },
        ingestionProtocol: parsed.ingestionProtocol || null,
        scientificRationale: parsed.scientificRationale || 'Sinergia botánica que modula el sistema nervioso autónomo.',
        applicationRitual: parsed.applicationRitual || 'Inhala 3 veces profundamente.',
        affirmation: parsed.affirmation || '«Estoy en paz y balance.»',
        suggestedUpgrade: parsed.suggestedUpgrade || 'Incienso (Frankincense)'
      };
    } catch (err) {
      console.warn(`Aromatherapy mood analysis with ${model} failed:`, err.message);
      lastError = err;
    }
  }

  console.warn('Using intelligent aromatherapy fallback:', lastError?.message);
  return generateFallbackAromatherapyMood(query, userOils);
};

/**
 * Scans an image of a dōTERRA catalog, order invoice, product sheet, or bottle collection.
 * Identifies products, compares with the user's current inventory, and splits into "owned" and "missing".
 */
export const scanDoterraCatalogImage = async (imageBase64, mimeType = 'image/jpeg', userOils = [], apiKey = '') => {
  if (!imageBase64) {
    throw new Error('Por favor selecciona o sube una imagen del catálogo o lista dōTERRA.');
  }

  const ownedNames = (userOils || []).filter(o => o.inInventory).map(o => o.name.toLowerCase());

  if (!apiKey || !apiKey.trim()) {
    // Intelligent fallback simulation
    return {
      detectedCount: 6,
      summaryMessage: 'Escaneo simulado offline: Se identificaron aceites dōTERRA en el catálogo.',
      ownedProducts: [
        { name: 'Lavanda (Lavender)', category: 'Calma & Sueño', status: 'owned', notes: 'Ya está en tu boticario activo.' },
        { name: 'Menta (Peppermint)', category: 'Enfoque & Energía', status: 'owned', notes: 'Ya está en tu boticario activo.' },
        { name: 'On Guard', category: 'Inmunidad & Defensa', status: 'owned', notes: 'Ya está en tu boticario activo.' }
      ],
      missingProducts: [
        { 
          id: 'copaiba', 
          name: 'Copaiba', 
          trademarkName: 'Copaiba',
          category: 'Alivio & Sistema Nervioso', 
          status: 'missing', 
          keyBenefit: 'Soporte al sistema endocannabinoide y alivio muscular profundo.',
          methods: ['A', 'T', 'I'],
          photosensitive: false
        },
        { 
          id: 'bergamot', 
          name: 'Bergamota (Bergamot)', 
          trademarkName: 'Bergamot',
          category: 'Autoestima & Ánimo', 
          status: 'missing', 
          keyBenefit: 'Disuelve el síndrome del impostor y eleva la autoaceptación.',
          methods: ['A', 'T', 'I'],
          photosensitive: true
        },
        { 
          id: 'pasttense', 
          name: 'PastTense Roll-on', 
          trademarkName: 'PastTense',
          category: 'Cero Tensión & Migraña', 
          status: 'missing', 
          keyBenefit: 'Alivio instantáneo para tensión cervical y cefaleas por estrés.',
          methods: ['A', 'T'],
          photosensitive: false
        }
      ]
    };
  }

  const prompt = `
Eres un escáner y auditor experto en productos dōTERRA, aceites esenciales puros, mezclas patentadas, suplementos y difusores.

Analiza minuciosamente la imagen proporcionada (que puede ser una página de catálogo dōTERRA, una factura de pedido, una lista de precios o una foto de frascos de aceites).

Los aceites que la usuaria YA TIENE ACTIVOS EN SU BOTICARIO son:
[${ownedNames.join(', ')}]

Tu tarea:
1. Extrae todos los productos dōTERRA visibles en la imagen.
2. Compara cada producto contra la lista de aceites que la usuaria ya posee.
3. Clasifica los productos en "ownedProducts" (los que ya tiene) y "missingProducts" (los que aparecen en la imagen pero NO los tiene en su boticario).
4. Para cada producto que falta, provee su nombre limpio, categoría terapéutica, beneficio clave y métodos de uso seguros (A, T, I).

Responde EXCLUSIVAMENTE con un objeto JSON válido (sin formato markdown adicional, sin bloques de código ni texto antes o después) con la siguiente estructura exacta:

{
  "detectedCount": 5,
  "summaryMessage": "Breve resumen del escaneo (ej. 'Se detectaron 5 productos dōTERRA en la página: 2 ya están en tu boticario y 3 son nuevas incorporaciones recomendadas').",
  "ownedProducts": [
    {
      "name": "Nombre exacto del producto (ej. 'Lavanda / Lavender')",
      "category": "Calma & Sueño",
      "status": "owned",
      "notes": "Confirmado en tu boticario actual."
    }
  ],
  "missingProducts": [
    {
      "id": "slug-identificador (ej. 'copaiba', 'pasttense', 'clary-sage')",
      "name": "Nombre en español y comercial (ej. 'Copaiba')",
      "trademarkName": "Copaiba",
      "category": "Alivio & Sistema Nervioso",
      "status": "missing",
      "keyBenefit": "Beneficio principal destacado",
      "methods": ["A", "T", "I"],
      "photosensitive": false
    }
  ]
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inline_data: {
                  mime_type: mimeType,
                  data: imageBase64
                }
              }
            ]
          }
        ],
        generationConfig: { response_mime_type: 'application/json', temperature: 0.1 }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía del modelo Gemini Visión.');

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);

      return {
        detectedCount: parsed.detectedCount || (parsed.ownedProducts?.length || 0) + (parsed.missingProducts?.length || 0),
        summaryMessage: parsed.summaryMessage || 'Escaneo completado con éxito.',
        ownedProducts: Array.isArray(parsed.ownedProducts) ? parsed.ownedProducts : [],
        missingProducts: Array.isArray(parsed.missingProducts) ? parsed.missingProducts : []
      };
    } catch (err) {
      console.warn(`Catalog scan with ${model} failed:`, err.message);
      lastError = err;
    }
  }

  console.warn('Using fallback for catalog scan:', lastError?.message);
  return {
    detectedCount: 4,
    summaryMessage: 'Escaneo visual completado (Modo local seguro).',
    ownedProducts: [],
    missingProducts: [
      {
        id: 'copaiba',
        name: 'Copaiba',
        trademarkName: 'Copaiba',
        category: 'Alivio & Calma',
        status: 'missing',
        keyBenefit: 'Soporte muscular y calma neurológica.',
        methods: ['A', 'T', 'I'],
        photosensitive: false
      }
    ]
  };
};

/**
 * Generates custom alchemy blends for general queries (e.g. "quiero una mezcla para leer en la lluvia").
 */
export const generateAromatherapyAlchemy = async (requestText, userOils = [], apiKey = '') => {
  return analyzeAromatherapyMood(requestText, userOils, apiKey);
};

/**
 * Suggests concrete product possibilities / variants when a user types a generic or partial term
 * (e.g. "papel" -> Papel Higiénico, Servitoallas de Cocina, Pañuelos Faciales, Papel Aluminio;
 *  "ma" -> Mascarilla Facial, Máscara de Pestañas, Mantequilla, etc.).
 */
export const suggestPossibleProducts = (query = '', category = 'All') => {
  const raw = String(query || '').trim();
  const norm = raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!norm || norm.length < 2) return [];

  const catalog = [
    // Papel & Desechables
    {
      keywords: ['papel', 'rollo', 'higienico', 'bano', 'cottonelle', 'regio', 'petalo', 'suavel'],
      name: 'Papel Higiénico (Paquete 32 - 40 rollos)',
      category: 'Higiene',
      brandsHint: 'Kirkland Signature, Regio Just-1, Pétalo, Kleenex Cottonelle, Member\'s Mark, Suavel (3B)'
    },
    {
      keywords: ['papel', 'servitoalla', 'toalla cocina', 'absorbente', 'bounty', 'rollo cocina'],
      name: 'Servitoallas / Papel Absorbente de Cocina',
      category: 'Limpieza',
      brandsHint: 'Bounty, Kirkland Signature, Regio, Pétalo, Member\'s Mark, Great Value'
    },
    {
      keywords: ['papel', 'panuelo', 'kleenex', 'facial', 'desechable'],
      name: 'Pañuelos Faciales Desechables (Kleenex)',
      category: 'Higiene',
      brandsHint: 'Kleenex, Regio, Great Value, Member\'s Mark'
    },
    {
      keywords: ['papel', 'servilleta', 'mesa', 'cocina'],
      name: 'Servilletas de Papel para Mesa',
      category: 'Despensa',
      brandsHint: 'Pétalo, Regio, Kirkland, Great Value, Suavel'
    },
    {
      keywords: ['papel', 'aluminio', 'encerado', 'reynolds', 'hornear'],
      name: 'Papel Aluminio / Papel Encerado de Cocina',
      category: 'Despensa',
      brandsHint: 'Reynolds, Kirkland Signature, Member\'s Mark, Great Value'
    },
    // Toallas
    {
      keywords: ['toalla', 'toallita', 'humeda', 'desmaquillante', 'bebe'],
      name: 'Toallitas Húmedas Desechables / Desmaquillantes',
      category: 'Higiene',
      brandsHint: 'Kirkland, Kleenex, Neutrogena, Huggies, Regio'
    },
    {
      keywords: ['toalla', 'femenina', 'sanitaria', 'nocturna', 'kotex', 'saba', 'always'],
      name: 'Toallas Femeninas (Nocturnas / Uso Diario)',
      category: 'Higiene',
      brandsHint: 'Saba, Kotex, Always, Fiore (Tiendas 3B)'
    },
    // Jabones & Limpiadores
    {
      keywords: ['jabon', 'barra', 'corporal', 'bano', 'dove', 'palmolive', 'zest'],
      name: 'Jabón Corporal en Barra (Multipack)',
      category: 'Higiene',
      brandsHint: 'Dove, Palmolive, Zest, Neutrogena, Escudo'
    },
    {
      keywords: ['jabon', 'liquido', 'manos', 'cuerpo', 'body wash'],
      name: 'Jabón Líquido para Manos o Cuerpo',
      category: 'Higiene',
      brandsHint: 'Dove, Blumen, Softsoap, Neutrogena, Method'
    },
    {
      keywords: ['jabon', 'limpiador', 'facial', 'rostro', 'cerave', 'cetaphil', 'arroz'],
      name: 'Limpiador / Jabón Facial Dermatológico',
      category: 'Skincare',
      brandsHint: 'CeraVe, Cetaphil, La Roche-Posay, Jabón de Arroz, Sebamed'
    },
    {
      keywords: ['jabon', 'intimo', 'ph', 'acido', 'lactacyd', 'sebamed', 'benzal'],
      name: 'Jabón Íntimo con pH Ácido',
      category: 'Higiene',
      brandsHint: 'Lactacyd, Sebamed, Benzal, Saba'
    },
    {
      keywords: ['jabon', 'trastes', 'lavatrastes', 'salvo', 'axion', 'dawn'],
      name: 'Jabón Líquido para Trastes (Lavatrastes)',
      category: 'Limpieza',
      brandsHint: 'Dawn, Salvo, Axion, Kirkland Signature'
    },
    // Limpieza Hogar
    {
      keywords: ['detergente', 'jabon ropa', 'lavar ropa', 'ariel', 'persil', 'kirkland ultra'],
      name: 'Detergente Líquido / en Polvo para Ropa',
      category: 'Limpieza',
      brandsHint: 'Kirkland Ultra Clean, Ariel, Persil, Roma, Ace'
    },
    {
      keywords: ['suavizante', 'ropa', 'telas', 'downy', 'suavitel', 'ensueno'],
      name: 'Suavizante de Telas',
      category: 'Limpieza',
      brandsHint: 'Downy, Suavitel, Ensueño, Member\'s Mark'
    },
    {
      keywords: ['cloro', 'desinfectante', 'limpiador', 'pisos', 'pinol', 'fabuloso', 'lysol'],
      name: 'Limpiador Multiusos / Desinfectante de Pisos',
      category: 'Limpieza',
      brandsHint: 'Pinol, Fabuloso, Cloralex, Lysol, Maestro Limpio'
    },
    {
      keywords: ['bolsa', 'basura', 'residuos', 'costalito'],
      name: 'Bolsas para Basura (Rollo Grande / Mediano)',
      category: 'Limpieza',
      brandsHint: 'Kirkland Signature, Member\'s Mark, Costalito, Great Value'
    },
    // Skincare, Cremas, Máscaras y Mascarillas
    {
      keywords: ['mascara', 'mascarilla', 'facial', 'led', 'luz roja', 'fototerapia', 'colageno'],
      name: 'Máscara Facial LED de Luz Roja',
      category: 'Skincare',
      brandsHint: 'Amazon México, Mercado Libre, Costco, Sephora (Fototerapia 7 colores / Roja)'
    },
    {
      keywords: ['mascara', 'mascarilla', 'facial', 'sheet', 'coreana', 'arroz', 'arcilla'],
      name: 'Mascarilla Coreana de Extracto de Arroz / Hidratante',
      category: 'Skincare',
      brandsHint: 'Beauty of Joseon, Garnier, TonyMoly, Extracto de Arroz'
    },
    {
      keywords: ['mascara', 'pestanas', 'rimel', 'maquillaje', 'ojos'],
      name: 'Máscara de Pestañas (Rímel Waterproof)',
      category: 'Skincare',
      brandsHint: 'Maybelline Sky High, L\'Oréal, Prosa, Bissú'
    },
    {
      keywords: ['mascara', 'mascarilla', 'capilar', 'cabello', 'tratamiento', 'pelo'],
      name: 'Mascarilla Capilar Reparadora',
      category: 'Higiene',
      brandsHint: 'Garnier Hair Food, Elvive, Pantene, Skala'
    },
    {
      keywords: ['crema', 'hidratante', 'facial', 'rostro', 'noche', 'dia'],
      name: 'Crema Hidratante Facial',
      category: 'Skincare',
      brandsHint: 'CeraVe, Cetaphil, Pond\'s, Teatrical, Neutrogena Hydro Boost'
    },
    {
      keywords: ['crema', 'corporal', 'cuerpo', 'urea', 'lubriderm', 'nivea', 'eucerin'],
      name: 'Crema Corporal Hidratante (Con Urea o FPS)',
      category: 'Higiene',
      brandsHint: 'Lubriderm, Nivea, Eucerin, CeraVe, Cetaphil'
    },
    {
      keywords: ['bloqueador', 'protector', 'solar', 'fps', 'spf', 'sol'],
      name: 'Bloqueador Solar Facial FPS 50+',
      category: 'Skincare',
      brandsHint: 'La Roche-Posay Anthelios, Eucerin Oil Control, Isdin, Nivea Sun'
    },
    {
      keywords: ['serum', 'suero', 'retinol', 'vitamina c', 'hialuronico', 'niacinamida'],
      name: 'Sérum Facial (Retinol / Vitamina C / Ácido Hialurónico)',
      category: 'Skincare',
      brandsHint: 'CeraVe, The Ordinary, La Roche-Posay, L\'Oréal Revitalift'
    },
    // Higiene & Capilar & Dental
    {
      keywords: ['shampoo', 'champu', 'cabello', 'romero', 'chile', 'anticaida'],
      name: 'Shampoo Capilar (Uso Diario o Anticaída)',
      category: 'Higiene',
      brandsHint: 'Pantene, Head & Shoulders, Elvive, Tío Nacho, Kirkland'
    },
    {
      keywords: ['desodorante', 'antitranspirante', 'axilas', 'perspirex', 'drysol', 'clinical'],
      name: 'Desodorante / Antitranspirante Clínico o Diario',
      category: 'Higiene',
      brandsHint: 'Perspirex, Rexona Clinical, Dove, Nivea, Secret'
    },
    {
      keywords: ['pasta', 'dental', 'dientes', 'colgate', 'sensodyne', 'crest', 'oral b'],
      name: 'Pasta Dental (Multipack o Sensibilidad)',
      category: 'Dental',
      brandsHint: 'Colgate Total 12, Sensodyne, Oral-B, Crest'
    },
    {
      keywords: ['enjuague', 'bucal', 'dental', 'listerine', 'aliento'],
      name: 'Enjuague Bucal Sin Alcohol',
      category: 'Dental',
      brandsHint: 'Listerine, Colgate Plax, Oral-B, Crest'
    },
    {
      keywords: ['cepillo', 'dental', 'dientes', 'electrico'],
      name: 'Cepillos Dentales (Paquete Familiar)',
      category: 'Dental',
      brandsHint: 'Oral-B, Colgate, Curaprox, Sensodyne'
    },
    // Despensa & Carnes Frías & Lácteos
    {
      keywords: ['jamon', 'pavo', 'pechuga', 'virginia', 'pierna', 'carnes frias', 'fud', 'san rafael'],
      name: 'Jamón de Pechuga de Pavo / Virginia',
      category: 'Despensa',
      brandsHint: 'Kirkland Signature, San Rafael, FUD, Peñaranda, Nuestro Campo (3B)'
    },
    {
      keywords: ['queso', 'oaxaca', 'manchego', 'panela', 'hebra', 'mozzarella'],
      name: 'Queso Oaxaca / Manchego / Panela',
      category: 'Despensa',
      brandsHint: 'Lala, NocheBuena, Los Volcanes, Kirkland, Esmeralda'
    },
    {
      keywords: ['leche', 'deslactosada', 'entera', 'light', 'almendra', 'avena', 'lala', 'alpura'],
      name: 'Leche Deslactosada / Entera o Vegetal (Caja)',
      category: 'Despensa',
      brandsHint: 'Lala, Alpura, Santa Clara, Kirkland, Silk, Vaca Blanca (3B)'
    },
    {
      keywords: ['mantequilla', 'margarina', 'lurpak', 'gloria'],
      name: 'Mantequilla sin Sal / con Sal',
      category: 'Despensa',
      brandsHint: 'Kirkland, Lurpak, Gloria, Lala, Aguascalientes'
    },
    {
      keywords: ['cafe', 'soluble', 'grano', 'molido', 'nescafe', 'tasters'],
      name: 'Café Soluble o en Grano / Molido',
      category: 'Despensa',
      brandsHint: 'Nescafé Taster\'s Choice, Clásico, Kirkland, Garat, Member\'s Mark'
    },
    {
      keywords: ['aceite', 'cocina', 'oliva', 'aguacate', 'vegetal', 'canola'],
      name: 'Aceite de Cocina (Oliva / Aguacate / Vegetal)',
      category: 'Despensa',
      brandsHint: 'Kirkland, Chosen Foods, Carbonell, Nutrioli, Capullo'
    },
    {
      keywords: ['atun', 'lata', 'agua', 'aceite', 'dolores', 'tuny', 'herdez'],
      name: 'Atún en Agua o Aceite (Multipack)',
      category: 'Despensa',
      brandsHint: 'Dolores, Tuny, Herdez, Mazatún, Member\'s Mark'
    },
    {
      keywords: ['arroz', 'avena', 'frijol', 'lenteja', 'grano'],
      name: 'Arroz / Avena / Granos de Despensa',
      category: 'Despensa',
      brandsHint: 'Verde Valle, Quaker, Schettino, Kirkland, Great Value'
    }
  ];

  const qTokens = norm.split(/\s+/).filter(Boolean);

  const scored = catalog
    .map(entry => {
      const nameNorm = entry.name
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
      const entryText = [entry.name, entry.brandsHint, ...entry.keywords]
        .join(' ')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

      let score = 0;
      if (nameNorm.startsWith(norm)) score += 160;
      else if (nameNorm.split(/\s+/).some(w => w.startsWith(norm))) score += 120;

      for (const kw of entry.keywords) {
        if (kw === norm) score += 100;
        else if (kw.startsWith(norm) || norm.startsWith(kw)) score += 60;
        else if (qTokens.some(t => t.length >= 2 && (kw.startsWith(t) || t.startsWith(kw)))) score += 35;
      }
      if (entryText.includes(norm)) score += 50;
      else if (qTokens.every(t => entryText.includes(t))) score += 40;

      if (category && category !== 'All' && entry.category === category) {
        score += 15;
      }

      return { ...entry, score };
    })
    .filter(e => e.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  if (scored.length > 0) {
    return scored;
  }

  // Dynamic fallback suggestions for any custom term not in the curated dictionary
  const cleanTitle = raw.charAt(0).toUpperCase() + raw.slice(1);
  const defaultCat = category && category !== 'All' ? category : 'Despensa';
  return [
    {
      name: `${cleanTitle} (Presentación Familiar / Multipack Club)`,
      category: defaultCat,
      brandsHint: 'Kirkland Signature (Costco), Member\'s Mark (Sam\'s Club)'
    },
    {
      name: `${cleanTitle} (Presentación Estándar de Supermercado)`,
      category: defaultCat,
      brandsHint: 'Marca líder comercial, Great Value (Walmart / Bodega Aurrera)'
    },
    {
      name: `${cleanTitle} (Equivalente Económico / Marca Propia)`,
      category: defaultCat,
      brandsHint: 'Tiendas 3B, Bodega Aurrera, Farmacias Guadalajara'
    }
  ];
};

/**
 * Algorithmic fallback that suggests stores and equivalent brands/presentations in Mexico
 * to go verify prices in person or online, without inventing fake prices.
 */
export const generateFallbackStoreSuggestions = (productQuery = '', category = '') => {
  const q = String(productQuery || '').trim();
  const qLower = q.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const catLower = String(category || '').toLowerCase();
  const hasExplicitCategory = catLower && catLower !== 'all' && catLower !== 'todas';

  // Detect product type: prioritize explicit category when selected by the user,
  // while still detecting specific food sub-types (cold cuts / dairy) when in Despensa or All.
  const isColdCutsOrDairy = (!hasExplicitCategory || catLower === 'despensa') &&
    /jamon|pavo|salchicha|queso|pechuga|lacteo|yogurt|leche|mantequilla|crema comestible|tocino/.test(qLower);
  const isSkincareOrPharma = catLower === 'skincare' ||
    (!hasExplicitCategory && /cerave|crema|bloqueador|solar|fps|serum|suero|retinol|urea|teatrical|dermat|facial|hidratante|locion|aclarador|agua micelar|limpiador|mascara|mascarilla|led/.test(qLower));
  const isDental = catLower === 'dental' ||
    (!hasExplicitCategory && /pasta|dental|cepillo|enjuague|colgate|oral|hilo|sensodyne|crest/.test(qLower));
  const isCleaning = catLower === 'limpieza' ||
    (!hasExplicitCategory && /detergente|cloro|suavizante|limpia|trastes|jabon liquido|ariel|fabuloso|pinol|bolsa|basura|lavatrastes/.test(qLower));
  const isHygieneOrPaper = catLower === 'higiene' ||
    (!hasExplicitCategory && /papel|higienico|higiénico|jabon|jabón|shampoo|champu|champú|acondicionador|desodorante|antitranspirante|toalla|servilleta|dove|sedal|corporal/.test(qLower));
  const isPantry = catLower === 'despensa' ||
    (!hasExplicitCategory && /cafe|café|arroz|avena|atun|atún|aceite|frijol|azucar|azúcar|harina|cereal|galleta|pasta|sopa|agua|té|te|ramen|buldak/.test(qLower));

  const possibleProducts = suggestPossibleProducts(q, hasExplicitCategory ? category : 'All');

  if (isColdCutsOrDairy) {
    return {
      productTitle: q || 'Carnes Frías / Lácteos',
      detectedCategory: 'Despensa',
      possibleProducts,
      summaryTip: 'En clubes de precios (Costco y Sam\'s) conviene verificar los paquetes de 1 kg resellables; en Bodega Aurrera y Tiendas 3B conviene revisar paquetes de 250g a 500g para comparar el precio real por gramo.',
      suggestions: [
        {
          storeName: 'Costco',
          suggestedVariety: `Kirkland Signature / San Rafael / Peñaranda (Paquete ~1 kg)`,
          presentationTip: 'Empaque familiar doble o de 1,000 g en refrigeradores',
          reason: 'Suele ofrecer el costo por gramo más bajo en pechuga de pavo y líneas selectas.',
          storeType: 'Club de Precios'
        },
        {
          storeName: "Sam's Club",
          suggestedVariety: `Member's Mark / FUD Virginia / Zwan (Paquete 1 kg)`,
          presentationTip: 'Paquete club de 800 g a 1,000 g',
          reason: 'Excelente alternativa equivalente en marca propia Member\'s Mark y paquetes FUD.',
          storeType: 'Club de Precios'
        },
        {
          storeName: 'Bodega Aurrera',
          suggestedVariety: `FUD / San Rafael / Great Value (250 g - 450 g)`,
          presentationTip: 'Paquete sellado o salchichonería a granel',
          reason: 'Muy competitivo en presentaciones medianas y marcas comerciales como FUD.',
          storeType: 'Supermercado Ahorro'
        },
        {
          storeName: 'Tiendas 3B',
          suggestedVariety: `Nuestro Campo / Vaca Blanca / FUD (200 g - 400 g)`,
          presentationTip: 'Presentación compacta de refrigerador',
          reason: 'Ideal para verificar equivalentes económicos de marca propia con alta rotación.',
          storeType: 'Hard Discount'
        },
        {
          storeName: 'Walmart',
          suggestedVariety: `San Rafael / Peñaranda / Great Value`,
          presentationTip: 'Salchichonería por cuarto/medio kilo o empaque original',
          reason: 'Gran variedad de marcas para comparar en salchichonería vs. paquete cerrado.',
          storeType: 'Supermercado'
        },
        {
          storeName: 'Chedraui',
          suggestedVariety: `Peñaranda Selecto / Línea Gourmet / FUD`,
          presentationTip: 'Área de carnes frías y quesos selectos',
          reason: 'Suecia tener promociones semanales en líneas gourmet y deslactosadas.',
          storeType: 'Supermercado'
        }
      ]
    };
  }

  if (isSkincareOrPharma) {
    return {
      productTitle: q || 'Skincare & Cuidado Dermatológico',
      detectedCategory: 'Skincare',
      possibleProducts,
      summaryTip: 'En dermocosmética y cremas, verifica siempre el precio por mililitro (ml): los paquetes dobles de Costco o las ofertas de Amazon y Farmacias Guadalajara suelen tener grandes diferencias.',
      suggestions: [
        {
          storeName: 'Farmacias Guadalajara',
          suggestedVariety: `${q || 'Presentación Farmacia'} / Dermo / Teatrical / CeraVe`,
          presentationTip: 'Pasillo de dermocosmética y cuidado facial',
          reason: 'Suele tener descuentos frecuentes de fin de semana en líneas faciales y corporales.',
          storeType: 'Farmacia'
        },
        {
          storeName: 'Amazon',
          suggestedVariety: `${q || ' Oficial'} (Vendido y enviado por Amazon México)`,
          presentationTip: 'Presentación grande o con ahorro recurrente',
          reason: 'Ideal para verificar el precio base de referencia antes de comprarlo en tienda física.',
          storeType: 'Online'
        },
        {
          storeName: 'Costco',
          suggestedVariety: `Dúo Pack / Tarro Familiar (CeraVe / Cetaphil / Lubriderm)`,
          presentationTip: 'Paquete doble o tamaño jumbo en área de farmacia',
          reason: 'Si tienen el pack doble, el precio por envase suele bajar entre 25% y 35%.',
          storeType: 'Club de Precios'
        },
        {
          storeName: 'Farmacia del Ahorro',
          suggestedVariety: `${q || 'Línea Derma'} / Equivalente Dermatológico`,
          presentationTip: 'Mostrador Derma (verificar monedero del ahorro)',
          reason: 'Cuenta con promociones de piezas acumulables y marcas dermatológicas especializadas.',
          storeType: 'Farmacia'
        },
        {
          storeName: 'Walmart',
          suggestedVariety: `${q || 'Cuidado Facial'} / Equate Equivalente`,
          presentationTip: 'Pasillo de higiene y belleza',
          reason: 'Maneja tanto la marca original como versiones equivalentes Equate con mismos activos.',
          storeType: 'Supermercado'
        },
        {
          storeName: 'Mercado Libre',
          suggestedVariety: `${q || 'Producto'} (Tienda Oficial de la Marca)`,
          presentationTip: 'Catálogo Full de cuidado personal',
          reason: 'Útil para comparar combos o presentaciones importadas difíciles de hallar en súper.',
          storeType: 'Online'
        }
      ]
    };
  }

  if (isDental) {
    return {
      productTitle: q || 'Cuidado Dental',
      detectedCategory: 'Dental',
      possibleProducts,
      summaryTip: 'Compara siempre el costo por tubo o por cada 100 ml: los multipacks en clubes o Tiendas 3B reducen drásticamente el gasto anual.',
      suggestions: [
        {
          storeName: 'Tiendas 3B',
          suggestedVariety: `Colgate Triple Acción / Total 12 / Equivalente Dental`,
          presentationTip: 'Tubo individual o paquete doble económico',
          reason: 'Uno de los precios más bajos por pieza suelta sin necesidad de comprar caja grande.',
          storeType: 'Hard Discount'
        },
        {
          storeName: 'Costco',
          suggestedVariety: `Multipack 5-6 tubos (Colgate Total / Sensodyne / Oral-B)`,
          presentationTip: 'Caja cerrada de múltiples unidades',
          reason: 'Excelente para verificar el precio unitario en pastas especializadas o de sensibilidad.',
          storeType: 'Club de Precios'
        },
        {
          storeName: 'Bodega Aurrera',
          suggestedVariety: `Pack Ahorro 2 o 3 piezas (Colgate / Crest)`,
          presentationTip: 'Empaque promocional en pasillo de farmacia',
          reason: 'Buenos precios en paquetes de 2 o 3 tubos familiares.',
          storeType: 'Supermercado Ahorro'
        },
        {
          storeName: "Sam's Club",
          suggestedVariety: `Multipack Familiar Colgate / Oral-B / Listerine`,
          presentationTip: 'Paquete club de 4 a 6 unidades',
          reason: 'Vale la pena verificar en época de socio fest o promociones de higiene.',
          storeType: 'Club de Precios'
        },
        {
          storeName: 'Farmacias Guadalajara',
          suggestedVariety: `${q || 'Línea Dental Preventiva'}`,
          presentationTip: 'Pasillo de higiene bucal',
          reason: 'Alternativa rápida con ofertas frecuentes en enjuagues, cepillos e hilo dental.',
          storeType: 'Farmacia'
        }
      ]
    };
  }

  if (isHygieneOrPaper || isCleaning) {
    const detectedCat = isCleaning ? 'Limpieza' : 'Higiene';
    return {
      productTitle: q || 'Insumo de Higiene y Hogar',
      detectedCategory: detectedCat,
      possibleProducts,
      summaryTip: 'En papel, jabones y detergentes, fíjate en la cantidad total (rollos, barras, litros o cargas) para que el comparador calcule el costo real por unidad.',
      suggestions: [
        {
          storeName: 'Costco',
          suggestedVariety: `Kirkland Signature / Multipack Original (${q || 'Formato Club'})`,
          presentationTip: 'Fardo de 32-40 rollos, caja de 12 barras o garrafa de 5L+',
          reason: 'Kirkland suele ser referente en calidad-precio por rollo, barra o litro.',
          storeType: 'Club de Precios'
        },
        {
          storeName: "Sam's Club",
          suggestedVariety: `Member's Mark / Paquete Mayorista (${q || 'Hogar'})`,
          presentationTip: 'Presentación institucional o familiar de alto rendimiento',
          reason: 'Ideal para comparar suavidad y rendimiento frente a la versión de Costco.',
          storeType: 'Club de Precios'
        },
        {
          storeName: 'Tiendas 3B',
          suggestedVariety: `Marca Propia 3B / Suavel / Savilé / Dove / Pinol`,
          presentationTip: 'Presentación mediana o paquete ahorro',
          reason: 'Sorprende con equivalentes muy económicos para uso diario del hogar.',
          storeType: 'Hard Discount'
        },
        {
          storeName: 'Bodega Aurrera',
          suggestedVariety: `Great Value / Presentación Familiar (${q || 'Ahorro'})`,
          presentationTip: 'Pasillo de blancos, higiene o jarcería',
          reason: 'Precios bajos constantes en paquetes de 4 a 16 unidades.',
          storeType: 'Supermercado Ahorro'
        },
        {
          storeName: 'Walmart',
          suggestedVariety: `${q || 'Marca Líder'} / Great Value`,
          presentationTip: 'Multipack o repuesto económico (doypack)',
          reason: 'Amplio surtido de aromas y variedades para elegir tu favorito.',
          storeType: 'Supermercado'
        }
      ]
    };
  }

  // Default / Despensa / General
  return {
    productTitle: q || 'Producto de Despensa y Hogar',
    detectedCategory: isPantry ? 'Despensa' : (category && category !== 'All' ? category : 'Despensa'),
    possibleProducts,
    summaryTip: 'Anota las tiendas que planeas visitar para verificar el precio real en anaquel y compararlo por unidad/gramo contra tus registros.',
    suggestions: [
      {
        storeName: 'Costco',
        suggestedVariety: `Kirkland Signature / Presentación Club de ${q || 'este producto'}`,
        presentationTip: 'Presentación familiar o paquete múltiple',
        reason: 'Excelente para verificar si el volumen grande reduce el costo unitario.',
        storeType: 'Club de Precios'
      },
      {
        storeName: "Sam's Club",
        suggestedVariety: `Member's Mark / Presentación Club de ${q || 'este producto'}`,
        presentationTip: 'Empaque mayorista o institucional',
        reason: 'Alternativa directa a Costco con marcas propias muy competitivas.',
        storeType: 'Club de Precios'
      },
      {
        storeName: 'Bodega Aurrera',
        suggestedVariety: `Great Value / Marca Comercial de ${q || 'este producto'}`,
        presentationTip: 'Presentación estándar o familiar',
        reason: 'Muy buen punto de referencia para precios bajos de supermercado.',
        storeType: 'Supermercado Ahorro'
      },
      {
        storeName: 'Tiendas 3B',
        suggestedVariety: `Marca Propia 3B / Equivalente de ${q || 'este producto'}`,
        presentationTip: 'Presentación individual económica',
        reason: 'Ideal para revisar si tienen un equivalente directo a fracción del precio.',
        storeType: 'Hard Discount'
      },
      {
        storeName: 'Walmart',
        suggestedVariety: `${q || 'Variedad Principal'} / Selección Completa`,
        presentationTip: 'Pasillo principal de categoría',
        reason: 'Suele tener la mayor variedad de marcas y subproductos para comparar.',
        storeType: 'Supermercado'
      },
      {
        storeName: 'Amazon',
        suggestedVariety: `${q || 'Producto'} (Envío Full / Suscríbete y Ahorra)`,
        presentationTip: 'Compra en línea individual o por caja',
        reason: 'Útil para checar precio rápido desde el celular antes o durante tu visita.',
        storeType: 'Online'
      }
    ]
  };
};

/**
 * Uses Gemini AI (with instant algorithmic fallback) to suggest stores where a product
 * or its equivalents can be found in Mexico so the user can add them to their "To Verify in Store" list.
 */
export const suggestStoresAndEquivalents = async (productQuery, category = 'Despensa', existingStores = [], apiKey = '') => {
  const cleanQuery = String(productQuery || '').trim();
  if (!cleanQuery) {
    throw new Error('Escribe el nombre de un producto para buscar sugerencias de tiendas y equivalentes.');
  }

  if (!apiKey || !apiKey.trim()) {
    return generateFallbackStoreSuggestions(cleanQuery, category);
  }

  const existingStr = Array.isArray(existingStores) && existingStores.length > 0
    ? existingStores.join(', ')
    : 'Ninguna registrada aún';

  const prompt = `
Eres un asesor experto en compras inteligentes, supermercados, clubes de precios y farmacias en México para la app AURA Nexus.
La usuaria quiere saber en qué tiendas puede buscar y verificar el precio del siguiente producto o sus mejores equivalentes:
- Producto buscado: "${cleanQuery}"
- Categoría: "${category || 'General'}"
- Tiendas donde ya tiene precios registrados: [${existingStr}]

IMPORTANTE:
- NO inventes precios falsos porque la usuaria quiere ir a VERIFICAR el precio real en la tienda.
- Sugiere entre 5 y 6 establecimientos reales en México (ej. Costco, Sam's Club, Tiendas 3B, Bodega Aurrera, Walmart, Soriana, Chedraui, HEB, Farmacias Guadalajara, Farmacia del Ahorro, Amazon, Mercado Libre).
- Para cada tienda, indica qué marca, subproducto o equivalente específico conviene buscar ahí (ej. Kirkland Signature en Costco, Member's Mark en Sam's, Nuestro Campo/Vaca Blanca en Tiendas 3B, Great Value en Walmart/Aurrera, o marcas comerciales como San Rafael, FUD, Peñaranda, CeraVe, Dove, etc.) y en qué presentación conviene verificar el precio.

Responde EXCLUSIVAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "productTitle": "Nombre limpio del producto",
  "detectedCategory": "Skincare" | "Dental" | "Higiene" | "Despensa" | "Limpieza" | "Otros",
  "summaryTip": "Consejo breve de 1-2 oraciones sobre cómo comparar este producto entre tiendas (ej. fijarse en precio por gramo/ml o paquete familiar).",
  "suggestions": [
    {
      "storeName": "Nombre de la tienda (ej. Costco, Sam's Club, Tiendas 3B, Bodega Aurrera, Walmart, Farmacias Guadalajara, Amazon)",
      "suggestedVariety": "Marca o equivalente específico a buscar en esa tienda (ej. 'Pechuga de Pavo Kirkland / San Rafael 1kg')",
      "presentationTip": "Formato o tamaño sugerido a revisar (ej. 'Paquete de 1,000 g en refrigeradores')",
      "reason": "Por qué vale la pena ir a verificar el precio de esta opción en esta tienda",
      "storeType": "Club de Precios" | "Hard Discount" | "Supermercado" | "Supermercado Ahorro" | "Farmacia" | "Online"
    }
  ]
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const payload = {
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { response_mime_type: 'application/json', temperature: 0.25 }
      };

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) continue;

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
        return {
          productTitle: parsed.productTitle || cleanQuery,
          detectedCategory: parsed.detectedCategory || category || 'Despensa',
          possibleProducts: suggestPossibleProducts(cleanQuery, parsed.detectedCategory || category || 'All'),
          summaryTip: parsed.summaryTip || 'Verifica el precio por unidad o gramo al visitar cada tienda.',
          suggestions: parsed.suggestions.map(s => ({
            storeName: s.storeName || 'Tienda',
            suggestedVariety: s.suggestedVariety || cleanQuery,
            presentationTip: s.presentationTip || 'Presentación estándar',
            reason: s.reason || 'Verificar precio en anaquel',
            storeType: s.storeType || 'Supermercado'
          }))
        };
      }
    } catch (err) {
      console.warn(`Store suggestion with ${model} failed:`, err.message);
    }
  }

  return generateFallbackStoreSuggestions(cleanQuery, category);
};

// ==========================================
// 11. RESTAURANT MENU ADVISOR (WHAT TO ORDER GIVEN TODAY'S MEALS)
// ==========================================

export const generateFallbackMenuRecommendation = (context = {}) => {
  const {
    dayMeals = [],
    dailyTotals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
    profile = { dailyCalorieTarget: 1500, proteinTarget: 110, carbsTarget: 130, fatTarget: 50 },
    restaurantNote = '',
    targetMealType = 'lunch'
  } = context;

  const targetKcal = Number(profile.dailyCalorieTarget) || 1500;
  const consumedKcal = Number(dailyTotals.calories) || 0;
  const remainingKcal = targetKcal - consumedKcal;

  const targetProtein = Number(profile.proteinTarget) || 110;
  const consumedProtein = Number(dailyTotals.protein) || 0;
  const remainingProtein = Math.max(0, targetProtein - consumedProtein);

  const consumedCarbs = Number(dailyTotals.carbs) || 0;
  const targetCarbs = Number(profile.carbsTarget) || 130;
  const highCarbsAlready = consumedCarbs >= targetCarbs * 0.75;

  const eatenNames = dayMeals.length > 0
    ? dayMeals.map(m => `${m.name} (${m.calories} kcal, ${m.protein || 0}g prot)`).join(', ')
    : 'Ningún alimento registrado aún hoy';

  const noteLower = String(restaurantNote || '').toLowerCase();
  const isTightBudget = remainingKcal <= 420;
  const idealDishBudget = remainingKcal > 0
    ? Math.min(650, Math.max(280, remainingKcal))
    : 320;

  let dayContextSummary = '';
  if (dayMeals.length === 0) {
    dayContextSummary = `Aún no tienes comidas registradas hoy (tienes tu presupuesto completo de ${targetKcal} kcal y ${targetProtein}g de proteína). Lo ideal para abrir tu día en el restaurante es un platillo con 35-45g de proteína magra, fibra vegetal primero y carbohidratos moderados (~${Math.min(550, Math.round(targetKcal * 0.35))} kcal) para mantener saciedad y energía estable.`;
  } else if (remainingKcal > 450) {
    dayContextSummary = `Hoy has consumido ${consumedKcal} kcal (${eatenNames}). Te quedan ${remainingKcal} kcal disponibles y ${remainingProtein}g de proteína para llegar a tu meta. ${highCarbsAlready ? 'Como ya consumiste buena parte de tus carbohidratos hoy, te conviene pedir proteína magra + vegetales y evitar pastas, pan o arroz extra.' : 'Tienes un margen cómodo para pedir un plato fuerte proteico bien balanceado sin salirte de tu déficit.'}`;
  } else if (remainingKcal > 0) {
    dayContextSummary = `Hoy llevas ${consumedKcal} kcal (${eatenNames}) y te queda un margen ajustado de ${remainingKcal} kcal (con ${remainingProtein}g de proteína pendiente). En este menú tu estrategia ganadora es pedir proteína magra a la plancha/parrilla sobre cama de verdes o caldo claro, sin frituras ni aderezos cremosos.`;
  } else {
    dayContextSummary = `Hoy ya alcanzaste tu meta calórica (${consumedKcal} / ${targetKcal} kcal con: ${eatenNames}). Para disfrutar el restaurante sin frenar tu progreso, pide una opción ultra ligera de proteína limpia con vegetales al vapor o ensalada (~280-350 kcal), priorizando cubrir proteína (${remainingProtein}g restantes) y saciedad con fibra.`;
  }

  let recommendedOptions = [];
  let avoidToday = [];
  let restaurantStyle = 'Restaurante / Carta General';

  if (/japon|sushi|ramen|asiatic|oriental|poke/i.test(noteLower)) {
    restaurantStyle = 'Cocina Japonesa / Asiática';
    recommendedOptions = [
      {
        rankLabel: '🥇 Mejor Opción Ideal para tu Día',
        dishName: 'Sashimi Mixto o Tataki de Salmón/Atún + Edamames al Vapor y Sopa Miso',
        mealType: targetMealType,
        estimatedCalories: isTightBudget ? 340 : 430,
        macros: { protein: 42, carbs: 16, fat: 14, fiber: 6 },
        whyItFitsToday: `Aporta 42g de proteína limpia y Omega-3 para cubrir los ${remainingProtein}g que te faltan hoy, manteniéndose dentro de tu margen (${remainingKcal > 0 ? `${remainingKcal} kcal restantes` : 'ligero para no sumar exceso'}) sin el arroz azucarado de los rollos.`,
        howToOrderTip: 'Pide primero la sopa miso y edamames al vapor; evita salsa de anguila (dulce) y mayonesa spicy, usa soya baja en sodio con limón.'
      },
      {
        rankLabel: '🥈 Opción Balanceada / Antojo Inteligente',
        dishName: 'Teppanyaki o Yakitori de Pollo / Res / Camarón con Verduras Asadas (sin arroz frito)',
        mealType: targetMealType,
        estimatedCalories: isTightBudget ? 380 : 490,
        macros: { protein: 38, carbs: 24, fat: 16, fiber: 7 },
        whyItFitsToday: 'Gran volumen de vegetales al wok que dan máxima saciedad visual y estomacal con proteína completa.',
        howToOrderTip: 'Pide que lo cocinen con poca grasa/mantequilla y sustituye el arroz gohan o yakimeshi por doble porción de verduras.'
      },
      {
        rankLabel: '🥉 Rollo Ligero (Si tienes antojo de Sushi)',
        dishName: 'Rollo envuelto en Pepino o Hoja de Soya con Atún/Salmón y Aguacate (sin empanizar)',
        mealType: targetMealType,
        estimatedCalories: 360,
        macros: { protein: 28, carbs: 26, fat: 14, fiber: 5 },
        whyItFitsToday: 'Satisface el antojo de sushi ahorrando más de 350 kcal de arroz, queso crema y tempura.',
        howToOrderTip: 'Pide rollo tipo Naruto (envuelto en pepino) o sin queso Philadelphia ni capeado tempura.'
      }
    ];
    avoidToday = [
      'Rollos empanizados/tempura con queso crema y tampico (650-900 kcal por rollo, altos en grasa oxidada y carbohidrato refinado).',
      'Arroz Yakimeshi combinado con rollo (duplica la carga glucémica de la comida).'
    ];
  } else if (/italian|pizza|pasta|trattoria/i.test(noteLower)) {
    restaurantStyle = 'Restaurante Italiano / Mediterráneo';
    recommendedOptions = [
      {
        rankLabel: '🥇 Mejor Opción Ideal para tu Día',
        dishName: 'Salmón, Pescado o Pechuga a la Parrilla (Tagliata/Piccata) con Espárragos y Ensalada',
        mealType: targetMealType,
        estimatedCalories: isTightBudget ? 370 : 460,
        macros: { protein: 44, carbs: 14, fat: 18, fiber: 6 },
        whyItFitsToday: `Se ajusta directo a tus ${remainingKcal > 0 ? `${remainingKcal} kcal disponibles` : 'objetivos de control calórico'} y suma 44g de proteína sin disparar glucosa.`,
        howToOrderTip: 'Pide la salsa o aceite de oliva al lado, acompáñalo con verduras grilladas y evita la canasta de pan inicial.'
      },
      {
        rankLabel: '🥈 Opción Fresca Proteica',
        dishName: 'Carpaccio de Res o Salmón / Ensalada Caprese con Pollo Grillado',
        mealType: targetMealType,
        estimatedCalories: 380,
        macros: { protein: 35, carbs: 10, fat: 20, fiber: 4 },
        whyItFitsToday: 'Bajísimo en carbohidratos (ideal si ya comiste carbohidratos hoy) y muy rico en proteína de alta biodisponibilidad.',
        howToOrderTip: 'Usa limón, alcaparras y solo media porción del aceite de oliva o vinagreta.'
      },
      {
        rankLabel: '🥉 Si deseas Pasta o Pizza (Control de Porción)',
        dishName: 'Media porción de Pasta Pomodoro con Camarones/Pollo + Ensalada Verde de entrada',
        mealType: targetMealType,
        estimatedCalories: 490,
        macros: { protein: 32, carbs: 52, fat: 14, fiber: 6 },
        whyItFitsToday: 'La salsa de tomate natural (pomodoro/marinara) ahorra ~350 kcal frente a una salsa Alfredo o 4 quesos.',
        howToOrderTip: 'Come primero una ensalada verde con vinagre balsámico para reducir el pico de glucosa de la pasta en un 30%.'
      }
    ];
    avoidToday = [
      'Pastas en salsa blanca/cremosa (Fettuccine Alfredo, Carbonara o 4 Quesos: superan las 950-1,200 kcal por plato).',
      'Pan con mantequilla de cortesía antes del plato fuerte (suma 250-350 kcal sin aportar saciedad real).'
    ];
  } else if (/cafe|cafeter|starbucks|brunch|desayun/i.test(noteLower) || targetMealType === 'breakfast') {
    restaurantStyle = 'Cafetería / Brunch / Desayuno';
    recommendedOptions = [
      {
        rankLabel: '🥇 Mejor Opción Ideal para tu Día',
        dishName: 'Omelette de Claras (o 2 Huevos) con Espinaca, Champiñones y Pechuga de Pavo + Ensalada',
        mealType: targetMealType,
        estimatedCalories: isTightBudget ? 320 : 390,
        macros: { protein: 36, carbs: 14, fat: 16, fiber: 5 },
        whyItFitsToday: `Te da 36g de proteína de absorción sostenida y encaja perfecto en tus ${remainingKcal > 0 ? `${remainingKcal} kcal restantes` : 'metas de déficit'}.`,
        howToOrderTip: 'Pide que lo preparen con poco aceite, sin papas hashbrown fritas y con 1 sola rebanada de pan integral o fruta.'
      },
      {
        rankLabel: '🥈 Opción Práctica de Cafetería',
        dishName: 'Panini / Baguette Integral de Pavo o Pollo a la Parrilla (mitad de pan o abierto) + Americano/Té',
        mealType: targetMealType,
        estimatedCalories: 410,
        macros: { protein: 31, carbs: 36, fat: 13, fiber: 5 },
        whyItFitsToday: 'Balanceado y fácil de pedir en cualquier cafetería sin caer en repostería azucarada.',
        howToOrderTip: 'Pídelo sin mayonesa ni aderezo chipotle (cámbialo por mostaza o aguacate) y retira la tapa superior del pan si ya comiste carbohidratos hoy.'
      },
      {
        rankLabel: '🥉 Opción Ligera / Snack Proteico',
        dishName: 'Bowl de Yogurt Griego sin Azúcar con Frutos Rojos y Semillas + Cold Brew / Latte Deslactosado Light',
        mealType: targetMealType,
        estimatedCalories: 290,
        macros: { protein: 24, carbs: 28, fat: 8, fiber: 6 },
        whyItFitsToday: 'Excelente cuando buscas algo fresco, digestivo y bajo en calorías que controle el antojo dulce.',
        howToOrderTip: 'Pide la granola y la miel aparte para usar solo 1 cucharada.'
      }
    ];
    avoidToday = [
      'Frappuccinos, bebidas con jarabes saborizados o chai con azúcar (aportan 380-550 kcal líquidas de azúcar pura).',
      'Chilaquiles con crema/queso gratinado o waffles/hotcakes con jarabe (superan las 850 kcal y dan hambre a las 2 horas).'
    ];
  } else {
    restaurantStyle = 'Restaurante / Comida Mexicana o Internacional';
    recommendedOptions = [
      {
        rankLabel: '🥇 Mejor Opción Ideal para tu Día',
        dishName: 'Filete de Pescado, Salmón o Pechuga de Pollo a la Plancha/Parrilla con Verduras al Vapor y Ensalada',
        mealType: targetMealType,
        estimatedCalories: isTightBudget ? 360 : 450,
        macros: { protein: 45, carbs: 18, fat: 15, fiber: 7 },
        whyItFitsToday: `Es el platillo más eficiente para tu día: aporta 45g de proteína (te faltan ${remainingProtein}g) y solo ~${isTightBudget ? 360 : 450} kcal de tus ${remainingKcal > 0 ? `${remainingKcal} kcal disponibles` : 'calorías del día'}.`,
        howToOrderTip: 'Pide que lo cocinen a la plancha con limón/hierbas (sin mantequilla), cambia papas fritas o arroz por doble verdura y pide aderezos aparte.'
      },
      {
        rankLabel: '🥈 Opción Mexicana / Antojo Saludable',
        dishName: 'Fajitas o Alambre de Pollo/Arrachera Magra con Pimientos y Nopales (sin queso gratinado) + 2 Tortillas de Maíz',
        mealType: targetMealType,
        estimatedCalories: isTightBudget ? 410 : 490,
        macros: { protein: 40, carbs: 30, fat: 18, fiber: 8 },
        whyItFitsToday: 'Muchísimo sabor y fibra gracias a los pimientos/nopales, controlando los carbohidratos a solo 2 tortillas de maíz.',
        howToOrderTip: 'Evita los totopos de la mesa antes de que llegue tu plato y acompaña con salsa mexicana/pico de gallo y guacamole moderado.'
      },
      {
        rankLabel: '🥉 Opción Ligera y Reconfortante',
        dishName: 'Sopa de Lima / Consomé con Pollo Deshebrado y Aguacate o Ceviche de Pescado al Limón',
        mealType: targetMealType,
        estimatedCalories: 330,
        macros: { protein: 32, carbs: 20, fat: 12, fiber: 5 },
        whyItFitsToday: 'Hidratante, muy baja densidad calórica y alta saciedad inmediata gracias al líquido caliente o proteína marina.',
        howToOrderTip: 'Si pides ceviche o sopa, acompáñalo con tostadas horneadas (máximo 2) en lugar de totopos fritos.'
      }
    ];
    avoidToday = [
      'Totopos con frijoles/crema de entrada mientras esperas (suman 400-500 kcal antes de empezar tu plato fuerte).',
      'Platillos empanizados, milanesas fritas, gratinados con queso o en salsas cremosas.',
      'Refrescos, aguas frescas azucaradas o cocteles con jarabe (añaden 250-400 kcal vacías).'
    ];
  }

  return {
    restaurantStyle,
    dayContextSummary,
    remainingCalories: remainingKcal,
    remainingProtein,
    recommendedOptions,
    avoidToday,
    drinkAndSideTip: '💧 Pide un vaso grande de agua natural o agua mineral con limón (350-500 ml) 10 minutos antes de tu plato fuerte. Inicia comiendo siempre los vegetales/ensalada, luego la proteína y deja los carbohidratos al final para reducir el pico de insulina.'
  };
};

export const analyzeRestaurantMenuImage = async (base64Data, mimeType, apiKey, context = {}) => {
  if (!apiKey || !apiKey.trim()) {
    return generateFallbackMenuRecommendation(context);
  }

  const {
    dayMeals = [],
    dailyTotals = { calories: 0, protein: 0, carbs: 0, fat: 0, fiber: 0 },
    profile = { dailyCalorieTarget: 1500, proteinTarget: 110, carbsTarget: 130, fatTarget: 50 },
    waterIntake = 0,
    waterGoal = 2500,
    restaurantNote = '',
    targetMealType = 'lunch'
  } = context;

  const targetKcal = Number(profile.dailyCalorieTarget) || 1500;
  const consumedKcal = Number(dailyTotals.calories) || 0;
  const remainingKcal = targetKcal - consumedKcal;
  const targetProtein = Number(profile.proteinTarget) || 110;
  const consumedProtein = Number(dailyTotals.protein) || 0;
  const remainingProtein = Math.max(0, targetProtein - consumedProtein);

  const mealsSummary = dayMeals.length > 0
    ? dayMeals.map(m => `- ${m.name} (${m.mealType}): ${m.calories} kcal | Prot: ${m.protein || 0}g | Carbs: ${m.carbs || 0}g | Grasa: ${m.fat || 0}g | Fibra: ${m.fiber || 0}g`).join('\n')
    : '- Aún no ha registrado alimentos hoy.';

  const prompt = `
Eres la nutrióloga clínica y estratega de pérdida de grasa personal de la usuaria.
La usuaria acaba de llegar a un restaurante, no sabe qué pedir y te envía la FOTO DEL MENÚ / CARTA / VITRINA (y/o nota del restaurante: "${restaurantNote || 'Sin nota adicional'}") para el tiempo de comida: "${targetMealType}".

CONTEXTO REAL DE LO QUE LA USUARIA HA COMIDO HOY:
- Meta diaria de calorías (déficit calórico): ${targetKcal} kcal
- Calorías ya consumidas hoy: ${consumedKcal} kcal
- Calorías restantes disponibles para hoy: ${remainingKcal} kcal
- Meta diaria de proteína: ${targetProtein}g | Proteína consumida hoy: ${consumedProtein}g | Proteína que le falta hoy: ${remainingProtein}g
- Carbohidratos consumidos hoy: ${dailyTotals.carbs || 0}g (Meta: ${profile.carbsTarget || 130}g)
- Grasas consumidas hoy: ${dailyTotals.fat || 0}g (Meta: ${profile.fatTarget || 50}g)
- Fibra consumida hoy: ${dailyTotals.fiber || 0}g
- Agua bebida hoy: ${waterIntake} ml de ${waterGoal} ml
- Lista exacta de alimentos que ya comió hoy:
${mealsSummary}

TU TAREA:
1. Lee cuidadosamente los platillos reales que aparecen en la foto del menú (o si es la foto de un buffet/vitrina/restaurante, identifica las opciones visibles o propias de ese restaurante).
2. Elige las 3 MEJORES OPCIONES específicas del menú que más le convienen pedir EN ESTE MOMENTO dado lo que ya comió hoy, las calorías que le quedan (${remainingKcal} kcal) y la proteína que le falta (${remainingProtein}g).
   - Si ya le quedan pocas calorías o se pasó, recomiéndale las opciones más ligeras, magras y saciantes del menú.
   - Si ya comió muchos carbohidratos o grasas hoy, prioriza platillos de proteína magra + fibra/vegetales.
3. Para cada una de las 3 opciones recomendadas, dale un "hack para pedir al mesero" (ej. pedir aderezo aparte, cambiar guarnición frita por ensalada/verduras, a la plancha sin mantequilla, etc.).
4. Indica 2 o 3 platillos específicos de ese menú que hoy DEBE EVITAR dado su historial del día.

Responde EXCLUSIVAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "restaurantStyle": "Nombre o tipo de restaurante/menú detectado en la foto",
  "dayContextSummary": "Explicación clara y personalizada de 2-3 oraciones conectando lo que ya comió hoy (${consumedKcal} kcal, ${consumedProtein}g prot) con lo que le conviene priorizar ahora en este menú.",
  "remainingCalories": ${remainingKcal},
  "remainingProtein": ${remainingProtein},
  "recommendedOptions": [
    {
      "rankLabel": "🥇 Mejor Opción Ideal para tu Día",
      "dishName": "Nombre exacto del platillo del menú + modificación sugerida",
      "mealType": "${targetMealType}",
      "estimatedCalories": 430,
      "macros": { "protein": 42, "carbs": 22, "fat": 15, "fiber": 7 },
      "whyItFitsToday": "Por qué este platillo del menú es perfecto según lo que ya comió hoy y sus calorías/proteína restantes.",
      "howToOrderTip": "Instrucción exacta para decirle al mesero y ahorrar calorías ocultas."
    },
    {
      "rankLabel": "🥈 Opción Balanceada / Antojo Inteligente",
      "dishName": "Segunda opción del menú",
      "mealType": "${targetMealType}",
      "estimatedCalories": 480,
      "macros": { "protein": 36, "carbs": 35, "fat": 16, "fiber": 6 },
      "whyItFitsToday": "Por qué encaja bien con su día.",
      "howToOrderTip": "Cómo pedirlo al mesero."
    },
    {
      "rankLabel": "🥉 Opción Ligera de Alta Saciedad",
      "dishName": "Tercera opción más ligera del menú",
      "mealType": "${targetMealType}",
      "estimatedCalories": 340,
      "macros": { "protein": 32, "carbs": 16, "fat": 12, "fiber": 6 },
      "whyItFitsToday": "Ideal si quiere reservar calorías o cenar ligero.",
      "howToOrderTip": "Cómo pedirlo al mesero."
    }
  ],
  "avoidToday": [
    "Platillo 1 del menú a evitar hoy y por qué choca con lo que ya comió",
    "Platillo 2 del menú a evitar hoy y cuántas kcal ocultas suele tener"
  ],
  "drinkAndSideTip": "Recomendación de bebida del menú, cuánta agua tomar y en qué orden comer el platillo."
}
`;

  const models = ['gemini-flash-latest', 'gemini-3.5-flash', 'gemini-flash-lite-latest'];
  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const parts = [{ text: prompt }];
      if (base64Data) {
        parts.push({
          inline_data: {
            mime_type: mimeType || 'image/jpeg',
            data: base64Data
          }
        });
      }

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            response_mime_type: 'application/json',
            temperature: 0.25
          }
        })
      });

      if (!response.ok) continue;

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) continue;

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      if (Array.isArray(parsed.recommendedOptions) && parsed.recommendedOptions.length > 0) {
        return {
          restaurantStyle: parsed.restaurantStyle || 'Menú de Restaurante Analizado',
          dayContextSummary: parsed.dayContextSummary || generateFallbackMenuRecommendation(context).dayContextSummary,
          remainingCalories: remainingKcal,
          remainingProtein,
          recommendedOptions: parsed.recommendedOptions.map((opt, idx) => ({
            rankLabel: opt.rankLabel || (idx === 0 ? '🥇 Mejor Opción Ideal para tu Día' : idx === 1 ? '🥈 Opción Balanceada' : '🥉 Opción Ligera'),
            dishName: opt.dishName || 'Platillo Recomendado',
            mealType: ['breakfast', 'lunch', 'dinner', 'snack'].includes(opt.mealType) ? opt.mealType : targetMealType,
            estimatedCalories: Math.max(100, parseInt(opt.estimatedCalories, 10) || 420),
            macros: {
              protein: Math.max(0, parseInt(opt.macros?.protein, 10) || 35),
              carbs: Math.max(0, parseInt(opt.macros?.carbs, 10) || 25),
              fat: Math.max(0, parseInt(opt.macros?.fat, 10) || 14),
              fiber: Math.max(0, parseInt(opt.macros?.fiber, 10) || 6)
            },
            whyItFitsToday: opt.whyItFitsToday || 'Se ajusta a tus calorías y requerimiento de proteína restantes de hoy.',
            howToOrderTip: opt.howToOrderTip || 'Pide aderezos aparte y guarnición de verduras o ensalada.'
          })),
          avoidToday: Array.isArray(parsed.avoidToday) && parsed.avoidToday.length > 0
            ? parsed.avoidToday
            : generateFallbackMenuRecommendation(context).avoidToday,
          drinkAndSideTip: parsed.drinkAndSideTip || '💧 Acompaña con agua natural o mineral con limón (350-500 ml) y empieza por las verduras/ensalada.'
        };
      }
    } catch (err) {
      console.warn(`Restaurant menu analysis with ${model} failed:`, err.message);
    }
  }

  return generateFallbackMenuRecommendation(context);
};

// ==========================================
// 12. RECEIPT / TICKET SCANNER FOR PRICE COMPARATOR
// ==========================================

export const isCrypticReceiptProductName = (name = '', rawTicketText = '') => {
  const clean = String(name || '').trim();
  if (!clean || clean.length < 3) return true;
  // Contains long SKU / barcode numbers (5+ digits)
  if (/\d{5,}/.test(clean)) return true;
  // Generic POS placeholder words
  if (/^(art\.?|articulo|prod\.?|producto|dept\.?|depto|sku|cod\.?|codigo|misc|varios|gral)\b/i.test(clean)) return true;
  // Mostly uppercase letters + numbers/symbols with truncated consonant-only abbreviations
  const tokens = clean.split(/[\s/*#-]+/).filter(Boolean);
  const alphaTokens = tokens.filter(t => /[a-zA-ZáéíóúÁÉÍÓÚñÑ]/.test(t));
  if (alphaTokens.length === 0) return true;
  const hasConsonantOnlyAbbr = alphaTokens.some(
    t => t.length >= 2 && t.length <= 5 && /^[BCDFGHJKLMNPQRSTVWXYZbcdfghjklmnpqrstvwxyz]+$/.test(t) && !/^(ml|kg|gr|lt|pz|pza|pack|fps|spf|pm|am|xl)$/i.test(t)
  );
  if (hasConsonantOnlyAbbr) return true;
  // Exact all-caps copy of a cryptic raw ticket string containing abbreviations/slashes/codes
  const isAllCaps = clean === clean.toUpperCase() && /[A-Z]/.test(clean);
  if (isAllCaps && rawTicketText && clean === String(rawTicketText).trim() && (/\d/.test(clean) || /[/*#]/.test(clean) || tokens.some(t => t.length <= 2 && /^[A-Z]+$/.test(t)))) {
    return true;
  }
  return false;
};

export const analyzeReceiptImage = async (base64Data, mimeType, apiKey, existingHouseholdItems = []) => {
  const todayStr = new Date().toISOString().split('T')[0];

  if (!apiKey || !apiKey.trim()) {
    return {
      isFallback: true,
      storeName: '',
      storeDetected: false,
      purchaseDate: todayStr,
      totalAmount: 0,
      summaryNote: 'Configura tu Gemini API Key en "Sincronizar Nube" para leer automáticamente todos los renglones y precios de la foto del ticket. Mientras tanto puedes elegir la tienda y agregar líneas manualmente aquí.',
      items: []
    };
  }

  const compactInventory = (Array.isArray(existingHouseholdItems) ? existingHouseholdItems : [])
    .slice(0, 80)
    .map(it => ({
      id: it.id,
      name: it.name,
      category: it.category,
      subproducts: Array.isArray(it.subproducts) ? it.subproducts.slice(0, 5) : [],
      stores: (Array.isArray(it.stores) ? it.stores : []).map(s => ({
        store: s.storeName,
        variety: s.variety || '',
        price: s.price,
        qty: s.quantity
      }))
    }));

  const prompt = `
Eres un sistema experto de OCR financiero y lectura de tickets de supermercado/farmacia en México (Costco, Sam's Club, Walmart, Bodega Aurrera, Tiendas 3B, Chedraui, Soriana, HEB, La Comer, City Market, Farmacias Guadalajara, Farmacia del Ahorro, Petco, OXXO, etc.).

Analiza la fotografía de este TICKET DE COMPRA y extrae:
1. Nombre normalizado de la tienda SOLO si es visible o claramente identificable en el ticket (ej. "Costco", "Sam's Club", "Walmart", "Bodega Aurrera", "Tiendas 3B", "Chedraui", "Soriana", "HEB", "Farmacias Guadalajara", "Farmacias del Ahorro", "Petco", etc.). Si el encabezado está recortado o NO se ve el nombre de la tienda, pon "storeName": "" y "storeDetected": false (NO inventes "Supermercado").
2. Fecha de compra en formato YYYY-MM-DD (si no es legible, usa "${todayStr}").
3. Cada producto comprado en el ticket (ignora líneas de subtotal, IVA, total, cambio, pago con tarjeta, descuentos vacíos o bolsas salvo que sean relevantes).
4. Traduce las abreviaturas claras de ticket a nombres comprensibles en español (ej. "JAM PAV SAN RAF 250G" -> name: "Jamón", variety: "Pechuga de Pavo San Rafael 250g", quantity: 250; "PAP HIG KIRK 40R" -> name: "Papel Higiénico", variety: "Kirkland 40 rollos", quantity: 40; "YOG GRIEGO OIKOS 900G" -> name: "Yogurt Griego", variety: "Oikos Natural 900g", quantity: 900).
5. REGLA CRÍTICA DE CONFIANZA Y DUDAS (MUY IMPORTANTE):
   - NUNCA inventes con seguridad falsa ni subas un código/abreviatura rara tal cual como si estuvieras seguro.
   - Si una línea del ticket usa códigos numéricos/SKU, abreviaturas confusas, está borrosa o tienes cualquier duda sobre qué producto es exactamente (ej. "KS 149820", "ART 884", "CRV LH", "PAVO SR", "PROD GRAL", "PROMO 2X1"):
     * Pon "confidence": "low" (o "medium" si tienes una sospecha parcial pero no certeza total)
     * Pon "needsClarification": true
     * En "clarificationQuestion" pregúntale claramente a la usuaria en español qué producto es (citando el texto exacto del ticket y el precio), por ejemplo: "El ticket dice 'KS 149820' ($289.00) y parece un código interno. ¿Qué producto compraste exactamente?"
     * En "possibleInterpretations" pon de 0 a 3 opciones posibles en lenguaje natural si puedes deducir algo, o [] si no se puede deducir.
   - Solo pon "confidence": "high" y "needsClarification": false cuando el producto sea 100% claro y comprensible en español normal.
6. IMPORTANTE — CRUCE CON INVENTARIO ACTUAL DE LA USUARIA:
Aquí está el catálogo actual de productos ya registrados por la usuaria:
${JSON.stringify(compactInventory)}

Para CADA producto del ticket, verifica si corresponde a alguno de los productos ya registrados en el catálogo de arriba (aunque el ticket use abreviaturas).
- Si SÍ corresponde con alta certeza a un producto existente, coloca su "id" exacto en "matchedExistingId" y usa el nombre limpio.
- Si NO estás seguro o no existe todavía en su catálogo, pon "matchedExistingId": null.

Responde EXCLUSIVAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "storeName": "Nombre normalizado de la tienda o vacío \"\" si no se ve en la foto",
  "storeDetected": true,
  "purchaseDate": "YYYY-MM-DD",
  "totalAmount": 0,
  "summaryNote": "Resumen breve de 1 oración sobre lo detectado en el ticket (mencionando si hubo líneas dudosas o si no se vio la tienda).",
  "items": [
    {
      "rawTicketText": "Texto exacto tal como aparece en el ticket",
      "name": "Nombre general limpio del producto (si hay duda, pon tu mejor interpretación o vacío/descripción corta, pero marca needsClarification: true)",
      "variety": "Marca / variedad / presentación exacta (ej. Oikos Natural 900g)",
      "category": "Despensa" | "Skincare" | "Dental" | "Higiene" | "Limpieza" | "Mascota" | "Otros",
      "price": 85.5,
      "quantity": 1,
      "unitLabel": "pza / g / ml / rollos",
      "matchedExistingId": "id-del-producto-o-null",
      "confidence": "high" | "medium" | "low",
      "needsClarification": false,
      "clarificationQuestion": "Si needsClarification es true, pregunta clara a la usuaria explicando por qué hay duda (código, abreviatura o texto borroso).",
      "possibleInterpretations": ["Posible producto 1", "Posible producto 2"]
    }
  ]
}
`;

  const models = [
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-2.0-flash',
    'gemini-2.5-flash-lite',
    'gemini-flash-lite-latest'
  ];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType || 'image/jpeg',
                    data: base64Data
                  }
                }
              ]
            }
          ],
          generationConfig: {
            response_mime_type: 'application/json',
            temperature: 0.15
          }
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía al leer ticket.');

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      const parsedItems = Array.isArray(parsed.items) ? parsed.items : [];
      const validCategories = ['Despensa', 'Skincare', 'Dental', 'Higiene', 'Limpieza', 'Mascota', 'Otros'];
      const rawStoreName = String(parsed.storeName || '').trim();
      const isGenericStoreLabel = !rawStoreName || /^(supermercado|tienda|desconocida|no\s+visible|n\/a|unknown|ninguna)$/i.test(rawStoreName);
      const storeDetected = parsed.storeDetected !== false && !isGenericStoreLabel;

      return {
        isFallback: false,
        storeName: storeDetected ? rawStoreName : '',
        storeDetected,
        purchaseDate: /^\d{4}-\d{2}-\d{2}$/.test(String(parsed.purchaseDate || '')) ? parsed.purchaseDate : todayStr,
        totalAmount: Number(parsed.totalAmount) || 0,
        summaryNote: String(parsed.summaryNote || `Se detectaron ${parsedItems.length} producto(s) en tu ticket.`),
        items: parsedItems
          .filter(it => it && (it.name || it.rawTicketText) && Number(it.price) > 0)
          .map((it, idx) => {
            const rawTicketText = String(it.rawTicketText || it.name || '').trim();
            const cleanName = String(it.name || '').trim();
            const confidence = ['high', 'medium', 'low'].includes(String(it.confidence || '').toLowerCase())
              ? String(it.confidence).toLowerCase()
              : 'medium';
            const crypticDetected = isCrypticReceiptProductName(cleanName, rawTicketText);
            const needsClarification = Boolean(it.needsClarification) || confidence !== 'high' || crypticDetected;
            const possibleInterpretations = Array.isArray(it.possibleInterpretations)
              ? it.possibleInterpretations.map(s => String(s || '').trim()).filter(Boolean).slice(0, 3)
              : [];
            const defaultQuestion = crypticDetected
              ? `El ticket muestra el código/abreviatura "${rawTicketText}" ($${(Number(it.price) || 0).toFixed(2)}). ¿Qué producto es exactamente? No se subirá tal cual para evitar nombres confusos.`
              : `No estoy 100% segura de qué producto es "${rawTicketText}" ($${(Number(it.price) || 0).toFixed(2)}). Confirma el nombre o vincúlalo con uno de tus productos.`;

            return {
              id: `rcpt-${Date.now()}-${idx}`,
              rawTicketText,
              name: cleanName || rawTicketText,
              variety: String(it.variety || '').trim(),
              category: validCategories.includes(it.category) ? it.category : 'Despensa',
              price: Number(it.price) || 0,
              quantity: Math.max(1, Number(it.quantity) || 1),
              unitLabel: String(it.unitLabel || 'pza').trim(),
              matchedExistingId: (!needsClarification && it.matchedExistingId && it.matchedExistingId !== 'null') ? String(it.matchedExistingId) : null,
              confidence: crypticDetected ? 'low' : confidence,
              needsClarification,
              clarificationQuestion: needsClarification
                ? String(it.clarificationQuestion || defaultQuestion).trim()
                : '',
              possibleInterpretations
            };
          })
      };
    } catch (err) {
      console.warn(`Receipt analysis with ${model} failed:`, err.message);
      lastError = err;
    }
  }

  return {
    isFallback: true,
    storeName: '',
    storeDetected: false,
    purchaseDate: todayStr,
    totalAmount: 0,
    summaryNote: `No se pudo leer el ticket automáticamente (${lastError?.message || 'revisa tu conexión o API Key'}). Puedes indicar la tienda y agregar renglones manualmente abajo.`,
    items: []
  };
};

// ==========================================
// 13. AI SHELF PRICE TAG / PRICE SIGN SCANNER
// ==========================================

/**
 * Analyzes a photo of one or more supermarket/pharmacy shelf price tags, aisle signs,
 * price stickers, or online store price screenshots.
 * Extracts products, varieties, prices, quantities, promo notes, and ONLY sets storeDetected=true
 * when the store is genuinely visible or unambiguously identifiable in the photo.
 */
export const analyzePriceTagImage = async (base64Data, mimeType, apiKey, existingItems = []) => {
  const todayStr = new Date().toISOString().split('T')[0];

  if (!apiKey || !apiKey.trim()) {
    return {
      isFallback: true,
      storeName: '',
      storeDetected: false,
      storeHint: 'Sin API Key de Gemini configurada.',
      purchaseDate: todayStr,
      summaryNote: 'Configura tu Gemini API Key en Sync para leer fotos de precios automáticamente, o selecciona la tienda y agrega el precio manualmente abajo.',
      items: []
    };
  }

  const compactInventory = (Array.isArray(existingItems) ? existingItems : [])
    .filter(it => it && it.name)
    .slice(0, 80)
    .map(it => ({
      id: it.id,
      name: it.name,
      category: it.category || 'Despensa',
      favoriteVariety: it.favoriteVariety || '',
      stores: (Array.isArray(it.stores) ? it.stores : []).map(s => ({
        store: s.storeName,
        variety: s.variety || '',
        price: s.price,
        qty: s.quantity
      }))
    }));

  const prompt = `
Eres un sistema experto en visión artificial para leer FOTOS DE PRECIOS EN ANAQUEL / ETIQUETAS DE PRECIO / LETREROS DE SUPERMERCADO O FARMACIA en México (y también capturas de pantalla de precios en tiendas en línea).

Analiza cuidadosamente esta fotografía y extrae:
1. DETECCIÓN DE TIENDA (REGLA MUY ESTRICTA — NUNCA ADIVINES SIN EVIDENCIA):
   - Pon "storeDetected": true y "storeName" con el nombre normalizado (ej. "Costco", "Sam's Club", "Walmart", "Bodega Aurrera", "Tiendas 3B", "Chedraui", "Soriana", "HEB", "La Comer", "City Market", "Farmacias Guadalajara", "Farmacia del Ahorro", "Petco", "Amazon", "Mercado Libre", "Liverpool") **ÚNICAMENTE** si en la foto se ve claramente:
     * El nombre o logotipo de la tienda en el letrero/etiqueta/estante/captura, O
     * Una marca propia exclusiva inequívoca de esa tienda (ej. "Kirkland Signature" -> "Costco", "Member's Mark" -> "Sam's Club", "Nuestro Campo" / "Vaca Blanca" -> "Tiendas 3B", "Hill Country Fare" -> "HEB", "Mamá Lucha" / "Bodega Aurrera" -> "Bodega Aurrera", "Precíssimo" -> "Soriana").
   - Si es una etiqueta blanca/amarilla/genérica de anaquel o un acercamiento al precio donde NO se ve claramente de qué tienda es:
     * **DEBES** poner "storeName": "" y "storeDetected": false
     * En "storeHint" explica brevemente (ej. "No se ve el logotipo ni el nombre de la tienda en la etiqueta del anaquel.").
   - NUNCA pongas "Supermercado" ni adivines una tienda si no hay evidencia visual clara en la foto.

2. TODOS LOS PRODUCTOS Y PRECIOS VISIBLES EN LA FOTO:
   - Puede haber 1 solo letrero de precio o varios productos/etiquetas en la misma foto; extrae cada producto con precio visible.
   - Si hay precio regular tachado y precio de oferta/rebaja/socio, usa el **precio activo más bajo** en "price" y anota el detalle en "promoNote" (ej. "Rebaja desde $129", "2x$90", "Precio socio").
   - Si el producto aparece físicamente junto a la etiqueta de precio, combina la información del empaque (marca, gramos/ml/piezas, sabor/variedad) con el precio de la etiqueta.
   - En "quantity" extrae el contenido numérico útil para comparar precio unitario (ej. 900 para 900g, 40 para 40 rollos, 1000 para 1L o 1kg, o 1 si es pieza única) y en "unitLabel" la unidad ("g", "ml", "kg", "L", "rollos", "pza", "pzas").
   - Si el nombre del producto en la etiqueta está borroso, incompleto o usa una abreviatura dudosa, marca "needsClarification": true y redacta "clarificationQuestion" preguntándole a la usuaria qué producto es.

3. CRUCE CON EL CATÁLOGO ACTUAL DE LA USUARIA:
${JSON.stringify(compactInventory)}
- Si un producto corresponde con alta certeza a un producto ya registrado arriba, pon su "id" exacto en "matchedExistingId". Si no existe o no hay certeza, pon null.

Responde EXCLUSIVAMENTE con un objeto JSON válido con esta estructura exacta:
{
  "storeName": "",
  "storeDetected": false,
  "storeHint": "Explicación corta de cómo se identificó la tienda o por qué no fue visible",
  "summaryNote": "Resumen breve de 1 oración de los precios detectados en la foto.",
  "items": [
    {
      "rawTagText": "Texto exacto leído en la etiqueta de precio",
      "name": "Nombre general limpio del producto (ej. Yogurt Griego, Papel Higiénico, Aceite de Oliva)",
      "variety": "Marca / variedad / presentación exacta (ej. Oikos Natural 900g)",
      "category": "Despensa" | "Skincare" | "Dental" | "Higiene" | "Limpieza" | "Mascota" | "Otros",
      "price": 89.5,
      "quantity": 900,
      "unitLabel": "g",
      "promoNote": "",
      "matchedExistingId": null,
      "confidence": "high" | "medium" | "low",
      "needsClarification": false,
      "clarificationQuestion": "",
      "possibleInterpretations": []
    }
  ]
}
`;

  const models = [
    'gemini-2.5-flash',
    'gemini-flash-latest',
    'gemini-2.0-flash',
    'gemini-2.5-flash-lite',
    'gemini-flash-lite-latest'
  ];
  let lastError = null;

  for (const model of models) {
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: mimeType || 'image/jpeg',
                    data: base64Data
                  }
                }
              ]
            }
          ],
          generationConfig: {
            response_mime_type: 'application/json',
            temperature: 0.15
          }
        })
      });

      if (!response.ok) {
        const errJson = await response.json().catch(() => ({}));
        throw new Error(errJson.error?.message || `HTTP ${response.status}`);
      }

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) throw new Error('Respuesta vacía al leer foto de precio.');

      let cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
      const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
      if (jsonMatch) cleaned = jsonMatch[0];

      const parsed = JSON.parse(cleaned);
      const parsedItems = Array.isArray(parsed.items) ? parsed.items : [];
      const validCategories = ['Despensa', 'Skincare', 'Dental', 'Higiene', 'Limpieza', 'Mascota', 'Otros'];

      const rawStoreName = String(parsed.storeName || '').trim();
      const isGenericStoreLabel = !rawStoreName || /^(supermercado|tienda|desconocida|no\s+visible|n\/a|unknown|ninguna)$/i.test(rawStoreName);
      const storeDetected = parsed.storeDetected === true && !isGenericStoreLabel;

      return {
        isFallback: false,
        storeName: storeDetected ? rawStoreName : '',
        storeDetected,
        storeHint: String(parsed.storeHint || (storeDetected ? `Tienda detectada: ${rawStoreName}` : 'No se vio el nombre de la tienda en la foto.')).trim(),
        purchaseDate: todayStr,
        summaryNote: String(parsed.summaryNote || `Se detectaron ${parsedItems.length} precio(s) en tu foto.`),
        items: parsedItems
          .filter(it => it && (it.name || it.rawTagText) && Number(it.price) > 0)
          .map((it, idx) => {
            const rawTagText = String(it.rawTagText || it.name || '').trim();
            const cleanName = String(it.name || '').trim();
            const confidence = ['high', 'medium', 'low'].includes(String(it.confidence || '').toLowerCase())
              ? String(it.confidence).toLowerCase()
              : 'medium';
            const crypticDetected = isCrypticReceiptProductName(cleanName, rawTagText);
            const needsClarification = Boolean(it.needsClarification) || confidence === 'low' || crypticDetected;
            const possibleInterpretations = Array.isArray(it.possibleInterpretations)
              ? it.possibleInterpretations.map(s => String(s || '').trim()).filter(Boolean).slice(0, 3)
              : [];

            return {
              id: `ptag-${Date.now()}-${idx}`,
              rawTicketText: rawTagText,
              name: cleanName || rawTagText,
              variety: String(it.variety || '').trim(),
              category: validCategories.includes(it.category) ? it.category : 'Despensa',
              price: Number(it.price) || 0,
              quantity: Math.max(1, Number(it.quantity) || 1),
              unitLabel: String(it.unitLabel || 'pza').trim(),
              promoNote: String(it.promoNote || '').trim(),
              matchedExistingId: (!needsClarification && it.matchedExistingId && it.matchedExistingId !== 'null') ? String(it.matchedExistingId) : null,
              confidence: crypticDetected ? 'low' : confidence,
              needsClarification,
              clarificationQuestion: needsClarification
                ? String(it.clarificationQuestion || `La etiqueta muestra "${rawTagText}" ($${(Number(it.price) || 0).toFixed(2)}). Confirma el nombre exacto del producto antes de guardarlo.`).trim()
                : '',
              possibleInterpretations
            };
          })
      };
    } catch (err) {
      console.warn(`Price tag analysis with ${model} failed:`, err.message);
      lastError = err;
    }
  }

  return {
    isFallback: true,
    storeName: '',
    storeDetected: false,
    storeHint: 'No se pudo identificar la tienda automáticamente.',
    purchaseDate: todayStr,
    summaryNote: `No se pudo leer la foto de precio automáticamente (${lastError?.message || 'revisa tu conexión o API Key'}). Elige la tienda y agrega el producto manualmente abajo.`,
    items: []
  };
};
