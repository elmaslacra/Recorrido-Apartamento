# Recorrido del apartamento

Visor Three.js en primera persona basado en Parquecor. El modelo original viene del repositorio Apartamento y se carga desde `public/apartamento.glb`.

Abre la carpeta en VS Code y ejecuta `node server.mjs` en la terminal. Despu�s abre http://localhost:4173. El visor descarga Three.js desde un CDN al abrirse.

- Haz clic en **Entrar al apartamento**.
- Usa WASD o las flechas para caminar, el rat�n para mirar y Esc para recuperar el cursor.
- Para cambiar el modelo, reemplaza `public/apartamento.glb`. Para indicar d�nde empieza el recorrido, exporta un objeto vac�o llamado `Spawn` desde Blender y ub�calo encima de un suelo transitable.
- En `main.js` puedes ajustar `eyeHeight` y `walkSpeed`. Las colisiones se calculan con la geometr�a del GLB.
