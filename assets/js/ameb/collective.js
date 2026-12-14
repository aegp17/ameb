export const ACTION_RULES = [
  { id: 'R1', stimulus: 'Marca en el suelo', rule: 'Zona de carga → revisar estado ∧ difundir mensaje específico', action: 'Permanecer si necesita recarga', kind: 'indirect' },
  { id: 'R2', stimulus: 'Marca en el suelo', rule: 'Zona segura → revisar estado ∧ difundir mensaje', action: 'Permanecer si necesita refugio', kind: 'indirect' },
  { id: 'R3', stimulus: 'Marca en el suelo', rule: 'Límite → detenerse', action: 'Planificar próxima acción', kind: 'indirect' },
  { id: 'R4', stimulus: 'Obstáculo', rule: 'Objeto fijo → parar', action: 'Planificar próxima acción', kind: 'indirect' },
  { id: 'R5', stimulus: 'Obstáculo', rule: 'Objeto móvil (robot) → planificar acción', action: 'Evadir o seguir', kind: 'indirect' },
  { id: 'R6', stimulus: 'Feromona artificial', rule: 'Concentración baja → depositar feromona', action: 'Depositar', kind: 'indirect' },
  { id: 'R7', stimulus: 'Feromona artificial', rule: 'Concentración alta → depositar y seguir rastro', action: 'Seguir rastro', kind: 'indirect' },
  { id: 'R8', stimulus: 'Mensaje recibido', rule: 'Mensaje global → analizar mensaje', action: 'Planificar próxima acción', kind: 'direct' },
  { id: 'R9', stimulus: 'Mensaje recibido', rule: 'Mensaje específico → revisar estado interno', action: 'Atender o ignorar', kind: 'direct' },
  { id: 'T', stimulus: 'Objeto a mover o presa a la vista', rule: 'Transporte: percibe el objeto → intentar moverlo o esperar (4.1.1). Cacería: percibe la presa → perseguirla y cercarla', action: 'Empujar, esperar, perseguir o reclutar', kind: 'indirect' }
];

export const RULE = { R1: 0, R2: 1, R3: 2, R4: 3, R5: 4, R6: 5, R7: 6, R8: 7, R9: 8, T: 9 };

export const CHANNELS = {
  xbee: { label: 'IEEE 802.15.4 (XBee)', range: 240, latency: 0.12, loss: 0.03 },
  bluetooth: { label: 'Bluetooth', range: 120, latency: 0.2, loss: 0.05 },
  wifi: { label: 'Wi-Fi', range: Infinity, latency: 0.06, loss: 0.01 }
};

export const MESSAGE_KIND_LABEL = {
  help: 'objeto: necesito ayuda',
  charger: 'zona de carga',
  flower: 'fuente de néctar',
  refuge: 'zona segura',
  failure: 'presento una falla',
  prey: 'presa a la vista'
};
