# Identidad de marca Checa v2

**Fuente única de la identidad de marca.** Vive aquí, en `PWA-Checa-Multimedia`, y el repo de la app (`jeal1498/Mi-Ruta`) apunta a esta carpeta cuando se pide la marca. Se publica en https://jeal1498.github.io/PWA-Checa-Multimedia/marca/

Aprobada el 17 oct 2026. Ya se aplica a la web (17 oct 2026); aún no a la app.

- **Logo:** el semáforo con la luz verde encendida y una ✓ dentro. Versiones en SVG: `semaforo*.svg` (solo semáforo), `logo-*.svg` (semáforo + «Checa»), `icono-app.svg`.
- **Texto del logo:** los SVG llaman a *Bricolage Grotesque 800*; si la fuente no está instalada cae a Arial Black. Para entregar a imprenta, convertir el texto a trazos.
- **Colores y medidas:** `tokens.json`, `tokens.css` y `colors-android.xml`.
- **Marca:** asfalto y hueso. El color solo decide: aceptar `#22C55E` (igual al verde del logo), considerar `#FACC15` (amarillo de la raya de la calle), rechazar `#EF4444`.
- **PNG:** `png/icono-32|180|192|512.png`, generados de `icono-app.svg`.
- **Láminas de diseño (reglas del logo, tipografía, voz, recursos, plantillas, subtítulos, movimiento, pop-up, marcas ajenas, material de venta y tarjeta de marca):** en el artifact «Checa: identidad de marca».
- **Sonido:** carpeta `sonido/` con los efectos oficiales (aprobados el 17 oct 2026): logo y aceptar con campanas, y considerar, rechazar, pop-up, número y sello del «tablero del auto». Sintetizados con `generar_sonidos.py`. Reglas en `sonido/README.md`.

## Posicionamiento y mensajes (nov 2026)
- **Emoción:** tranquilidad económica a través del control. No se venden funciones; se vende la transformación (antes: incertidumbre al aceptar viajes; después: información para decidir y control de la jornada).
- **Eslogan:** «Tu trabajo vale. Asegúrate de que cada viaje también.»
- **Promesa:** Trabaja con más control. Decide con información. Cuida lo que ganas.
- **Pilares:** tranquilidad · control · seguridad económica · libertad.
- **Mensajes prioritarios:** «Facturar no es lo mismo que ganar» · «No aceptes viajes a ciegas» · «Tu tiempo también cuesta» · «Tú decides qué viajes merecen la pena» · «Trabaja con números, no con suposiciones».
- **Tono:** directo, cercano al lenguaje de los conductores, práctico, transparente; sin prometer ganancias garantizadas.
- **Planes:** 1 mes $149 (30 d) · 6 meses $399 (180 d, el que se impulsa) · 1 año $699 (365 d); todos dan lo mismo.
- Detalle completo: `marketing/plan/identidad-comercial.md` en el repo `jeal1498/APK-CHECA`.
