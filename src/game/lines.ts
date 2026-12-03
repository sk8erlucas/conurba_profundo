/**
 * Todas las líneas HABLADAS del juego (subtítulos + voz).
 * Es el guion cerrado para generar las voces en ElevenLabs:
 * cada `id` se busca como `public/voices/<id>.mp3`. Si no está, solo se muestra el subtítulo.
 * La `emotion` es la acotación para la generación (ver plan/05-voces-elevenlabs.md).
 */
export type Speaker = 'Diego' | 'Tipo' | 'GPS';

export interface Line {
  speaker: Speaker;
  text: string;
  emotion: string;
}

export const LINES = {
  // --- Escena 1: semáforo ---
  diego_rojo_1: { speaker: 'Diego', text: 'Está en rojo…', emotion: '[cansado, para sí mismo]' },
  diego_rojo_2: { speaker: 'Diego', text: 'Dale, cambiá…', emotion: '[impaciente, en voz baja]' },
  diego_rojo_3: { speaker: 'Diego', text: 'No pasa nadie y yo acá como un boludo esperando.', emotion: '[fastidiado, medio riéndose]' },
  diego_rojo_4: { speaker: 'Diego', text: 'Está en rojo.', emotion: '[seco]' },
  diego_raro: { speaker: 'Diego', text: '…¿Qué fue eso?', emotion: '[susurro, asustado]' },
  diego_vibra: { speaker: 'Diego', text: '¿Quién jode a esta hora?', emotion: '[resoplando]' },
  diego_gasoil: { speaker: 'Diego', text: '¿Solo? Obvio que estoy solo…', emotion: '[en voz baja, mirando para atrás]' },
  diego_mensaje_1: { speaker: 'Diego', text: '¿Qué…? Yo no escribí eso.', emotion: '[confundido, en voz baja]' },
  diego_mensaje_2: { speaker: 'Diego', text: 'Otra vez… yo no puse eso.', emotion: '[nervioso, mirando el celular]' },
  diego_verde: { speaker: 'Diego', text: 'Verde. Por fin.', emotion: '[alivio cansado]' },

  // --- Escena 2: el tipo haciendo dedo ---
  diego_sin_senal: { speaker: 'Diego', text: 'Uh, me quedé sin señal. Justo acá.', emotion: '[molesto]' },
  diego_espejo: { speaker: 'Diego', text: '¿Ese estaba ahí recién?', emotion: '[en voz baja, inquieto]' },
  diego_loop_1: { speaker: 'Diego', text: '¿Qué…? Ya pasé por acá.', emotion: '[confundido, respiración agitada]' },
  diego_loop_2: { speaker: 'Diego', text: 'Otra vez él.', emotion: '[asustado, seco]' },
  diego_loop_3: { speaker: 'Diego', text: '¿Y si paro…?', emotion: '[susurro, con miedo]' },
  gps_detengase: { speaker: 'GPS', text: 'Deténgase.', emotion: '[voz de sistema, plana]' },

  tipo_01: { speaker: 'Tipo', text: 'Gracias, maestro. Hace rato que estaba ahí.', emotion: '[tranquilo, amable de más]' },
  diego_01: { speaker: 'Diego', text: '¿Hasta dónde vas?', emotion: '[nervioso, tratando de sonar normal]' },
  tipo_02: { speaker: 'Tipo', text: 'Hasta donde vayas vos.', emotion: '[sonriendo, en voz baja]' },
  gps_nunca: { speaker: 'GPS', text: 'Ruta recalculada. Tiempo restante: nunca.', emotion: '[voz de sistema, plana]' },
  tipo_03: { speaker: 'Tipo', text: 'No le hagas caso a esa. No sabe nada.', emotion: '[despectivo, tranquilo]' },
  tipo_04: { speaker: 'Tipo', text: '¿Vas al country? Linda zona. De ahí no sale nadie.', emotion: '[conversador, inquietante]' },
  diego_02: { speaker: 'Diego', text: 'Voy a jugar al Age con unos amigos.', emotion: '[incómodo]' },
  tipo_05: { speaker: 'Tipo', text: 'Ah, el Age. Yo jugaba. Me quedé clavado en mil doscientos de Elo… años.', emotion: '[nostálgico, lento]' },
  tipo_06: {
    speaker: 'Tipo',
    text: 'Esto es igual, ¿viste? Das vueltas y vueltas y siempre volvés al mismo lugar.',
    emotion: '[en voz baja, inquietante]',
  },
  diego_03: { speaker: 'Diego', text: '…', emotion: '[respiración contenida]' },
  tipo_07: { speaker: 'Tipo', text: 'Dale, que tus amigos te están esperando.', emotion: '[amable]' },
  tipo_08: { speaker: 'Tipo', text: 'Nos están esperando.', emotion: '[susurro, muy cerca]' },
  tipo_mira: { speaker: 'Tipo', text: 'Mirá la calle, maestro. No a mí.', emotion: '[sin moverse, frío]' },
  diego_donde: { speaker: 'Diego', text: '¿Dónde…? ¿Dónde está?', emotion: '[aterrado, respiración agitada]' },
  diego_puerta: { speaker: 'Diego', text: 'La puerta no se abrió… No se abrió.', emotion: '[en shock, susurrando]' },

  // --- Final de la escena 2 / arranque de la escena 3 (la rueda) ---
  diego_rueda: { speaker: 'Diego', text: '¡No, no, no! ¿Qué fue eso?', emotion: '[gritando del susto]' },
  diego_bajar: { speaker: 'Diego', text: 'La rueda… Voy a tener que bajarme a ver.', emotion: '[resignado, con miedo, en voz baja]' },
  diego_afuera: { speaker: 'Diego', text: 'Qué silencio que hay…', emotion: '[susurro, mirando alrededor]' },
  diego_lejos: { speaker: 'Diego', text: 'No. No me alejo del auto.', emotion: '[nervioso, para sí mismo]' },
  diego_goma: { speaker: 'Diego', text: 'La de atrás. Reventada… la puta madre.', emotion: '[resignado, puteando bajito]' },

  // --- Escena 3: cambiar la rueda ---
  diego_saco: { speaker: 'Diego', text: '¿Y esto? Esto no es mío… Es un saco. De traje.', emotion: '[en voz baja, confundido]' },
  diego_figura: { speaker: 'Diego', text: 'Hay alguien ahí. En la calle.', emotion: '[susurrando, con miedo]' },
  diego_adentro: { speaker: 'Diego', text: '¿Hay alguien… adentro del auto?', emotion: '[aterrado, casi sin voz]' },
  diego_foto: { speaker: 'Diego', text: '¿Quién sacó esta foto…? Soy yo. Desde atrás.', emotion: '[temblando, respiración agitada]' },
  tipo_oido: { speaker: 'Tipo', text: 'Ya casi terminás, maestro.', emotion: '[susurro, pegado al oído]' },
  diego_trabas: { speaker: 'Diego', text: 'Dale, dale, abrite… ¡Abrite!', emotion: '[desesperado, forcejeando]' },
  diego_baul: { speaker: 'Diego', text: '¿Qué… qué hay en el baúl?', emotion: '[susurro, aterrado]' },

  // --- Escena 8: la llegada al country ---
  diego_country: { speaker: 'Diego', text: 'Los Alerces. Por fin… luz.', emotion: '[aliviado, exhalando largo]' },
  diego_garita: { speaker: 'Diego', text: '¿No hay nadie en la garita? Siempre hay alguien…', emotion: '[extrañado, en voz baja]' },
  diego_barrera: { speaker: 'Diego', text: '¿Y eso…? La barrera. Se bajó sola.', emotion: '[susurro, mirando por el espejo]' },
  diego_nadie: { speaker: 'Diego', text: 'Todo prendido y ni un alma. Ni un perro.', emotion: '[en voz baja, inquieto]' },

  // --- Final: llegar a casa ---
  diego_llegue: { speaker: 'Diego', text: 'Llegué. Llegué, la puta madre.', emotion: '[aliviado, exhalando, casi riéndose]' },
  diego_casa: { speaker: 'Diego', text: 'Bueno. Ahora sí… a jugar.', emotion: '[más tranquilo, exhalando]' },
  diego_notas: { speaker: 'Diego', text: 'Las notas de tercero… mañana. Mañana.', emotion: '[cansado, para sí mismo]' },
  diego_age: { speaker: 'Diego', text: 'Ahh, el Age… Ahora sí empieza el verdadero horror.', emotion: '[aliviado, sonriendo, con ironía]' },
} satisfies Record<string, Line>;

export type LineId = keyof typeof LINES;
