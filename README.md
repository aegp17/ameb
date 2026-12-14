# AMEB · simulación en el navegador

Simulación interactiva de **AMEB**, la arquitectura para sistemas multi-robots con comportamiento emergente de la tesis doctoral *Cooperación de Múltiples Robots* (Ángel Eduardo Gil Pérez, Universidad de Los Andes, Mérida, 2019).

A un lado, el entorno donde los robots interactúan; al otro, el modelo de la arquitectura con el flujo de información en vivo: estímulos, reglas, mensajes, emociones y conocimiento. No hay servidor: todo corre en el navegador.

## Qué se puede hacer

- Elegir uno de los tres escenarios de la tesis: transporte cooperativo de un objeto (4.1.1), búsqueda de rutas con feromona (4.1.2) y recolección de néctar (4.2.1.3 y 4.3.3.1). Hay un cuarto, la cacería cooperativa, que la tesis cita (1.7 y 1.8) pero no verifica: se añade como extensión.
- Cambiar el número de robots, desde 10 hasta el máximo que la página mide en el equipo al cargar.
- Apagar las emociones, el reconocimiento AR2P o la feromona, y cambiar el canal de radio, para comparar.
- Hacer clic en un robot y ver su estado mental EM = ⟨C, E, M⟩, sus subestados, cómo lo reconocen los demás y su flujo de información.
- Verificar la emergencia con el mapa cognitivo difuso, alimentado por la simulación o por las tablas 4.8 y 4.9.

## Correrlo en local

```sh
python3 -m http.server 8000
```

y abrir `http://localhost:8000`. Los módulos ES no cargan desde `file://`.

Pruebas, con Node 20 o superior:

```sh
npm test
```

## De la tesis al código

| Tesis | Código |
|---|---|
| Nivel individual: percepción (ec. 3.1), actuación (ec. 3.2), módulo conductual | `assets/js/sim/robot.js` |
| Modelo emocional, subestados BS, OS, SS, IS y sistema difuso | `assets/js/ameb/emotion.js` |
| Nivel colectivo: gestores de interacciones, mensajes ⟨I, Sf, Ee, Er⟩, canal y acciones (tabla 3.1) | `assets/js/ameb/collective.js`, `assets/js/sim/world.js` |
| Nivel de conocimiento: socialización, agregación y apropiación | `assets/js/ameb/knowledge.js` |
| Reconocimiento de emociones con AR2P (sección 4.3) | `assets/js/ameb/ar2p.js` |
| Verificación con mapa cognitivo difuso (sección 4.2, ec. 4.1) | `assets/js/ameb/fcm.js` |
| Escenarios | `assets/js/sim/scenarios.js` |
| Feromona artificial (ec. 2.1 y 2.2) | `assets/js/sim/robot.js`, `assets/js/sim/space.js` |

## Qué completa esta implementación

La tesis fija la estructura, pero no publica todos los valores numéricos. Aquí se eligieron así:

- **Base de reglas difusas:** 81 reglas monótonas en las cuatro entradas, generadas por puntuación. La tesis muestra cuatro de ejemplo.
- **Subestados:** ventana móvil de unos 15 s en lugar del tiempo total, para que la emoción pueda cambiar.
- **AR2P:** los pesos de los módulos de emoción se derivan de la base de reglas. El ejemplo de la tabla 4.11 se reproduce en las pruebas.
- **Mapa cognitivo difuso:** relaciones de la sección 4.2 con peso 0,5 y función sigmoide.
- **Evasión entre robots:** separación reactiva con sondas, no ORCA.
- **Colores de emoción:** escala divergente de ira a alegría, validada para daltonismo sobre el fondo oscuro.

## Cita

Gil Pérez, Á. E. (2019). *Cooperación de Múltiples Robots*. Tesis doctoral, Doctorado en Ciencias Aplicadas, Facultad de Ingeniería, Universidad de Los Andes, Mérida, Venezuela.

## Cómo citar

El repositorio trae un [`CITATION.cff`](CITATION.cff): GitHub muestra el botón «Cite this repository» con la referencia de la tesis.

## Licencia

El código se publica con la [licencia MIT](LICENSE).
