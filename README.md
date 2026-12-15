# The Piñas Family Awards 2026 🍍

Aplicación independiente para las votaciones familiares. Está hecha con React, Vite y Supabase.

## Incluye
- Selector de participantes por familia (30 personas precargadas).
- Adultos compiten con adultos; niños con niños.
- Todos los participantes pueden votar en categorías de adultos, niños y premios mixtos.
- Autovoto bloqueado.
- Un envío por participante; el estado queda guardado en Supabase.
- Panel privado para revisar quién votó y quién falta.
- Los resultados no se muestran a los votantes.

> **Importante sobre identidad:** el selector de nombre bloquea el registro elegido, pero no demuestra que la persona sea quien dice ser. Para una votación con identidad más estricta, entrega un PIN individual a cada participante y valida ese PIN antes de permitir votar.

## 1. Crear el proyecto Supabase
1. Entra a https://supabase.com/ y crea un proyecto nuevo para estos premios (recomendado para mantenerlo separado de 100 Piñas Dijeron).
2. Abre **SQL Editor**.
3. Copia y ejecuta todo `supabase/schema.sql`.
4. En **Project Settings → API**, copia `Project URL` y `anon/public key`.

## 2. Configurar el proyecto
En la carpeta del proyecto, crea un archivo llamado `.env` (copia `.env.example`) y agrega:

```env
VITE_SUPABASE_URL=https://TU-PROYECTO.supabase.co
VITE_SUPABASE_ANON_KEY=TU_CLAVE_PUBLICA
```

La clave `anon/public` se puede usar en el frontend con RLS habilitado. **Nunca** pongas la `service_role` en este proyecto.

## 3. Crear el acceso de administración
1. En Supabase abre **Authentication → Users → Add user**.
2. Crea tu usuario con correo y contraseña.
3. Copia el UUID del usuario recién creado.
4. En SQL Editor ejecuta (reemplazando el UUID):

```sql
insert into public.family_award_admins(user_id)
values ('PEGA-AQUI-EL-UUID');
```

Solo las cuentas registradas en `family_award_admins` podrán entrar al panel de administración y consultar los votos.

## 4. Probar en tu Mac
Abre Terminal dentro de la carpeta y ejecuta:

```bash
npm install
npm run dev
```

Abre la dirección local que te indique Vite (normalmente `http://localhost:5173`).

Antes de publicar, prueba:
- Que aparezcan los 30 nombres.
- Que cada participante pueda enviar una boleta.
- Que el nombre pase a “Ya votó”.
- Que no permita autovoto.
- Que el panel de administración muestre la participación.

## 5. Subir a GitHub y publicar
1. Crea un repositorio nuevo en GitHub llamado exactamente `pinas-family-awards`.
2. En `vite.config.ts` ya está configurada la ruta `/pinas-family-awards/`. Si eliges otro nombre, cambia esa ruta.
3. Sube el proyecto:

```bash
git init
git add .
git commit -m "Crea The Piñas Family Awards 2026"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/pinas-family-awards.git
git push -u origin main
```

4. En GitHub ve a **Settings → Pages** y selecciona **GitHub Actions** como fuente.
5. Crea `.github/workflows/deploy.yml` con el contenido de abajo.
6. En GitHub abre **Settings → Secrets and variables → Actions → New repository secret** y crea:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
7. Revisa la pestaña **Actions**. Cuando termine el workflow, abre la URL de GitHub Pages.

### Workflow de GitHub Pages

Crea el archivo `.github/workflows/deploy.yml`:

```yaml
name: Deploy to GitHub Pages
on:
  push:
    branches: [main]
  workflow_dispatch:
permissions:
  contents: read
  pages: write
  id-token: write
concurrency:
  group: pages
  cancel-in-progress: true
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
      - run: npm install
      - run: npm run build
        env:
          VITE_SUPABASE_URL: ${{ secrets.VITE_SUPABASE_URL }}
          VITE_SUPABASE_ANON_KEY: ${{ secrets.VITE_SUPABASE_ANON_KEY }}
      - uses: actions/upload-pages-artifact@v3
        with:
          path: ./dist
  deploy:
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    runs-on: ubuntu-latest
    needs: build
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

## 6. Fotos familiares
El selector ya está agrupado por familia y muestra iniciales. Cuando tengas las 30 fotos, se pueden añadir al proyecto y reemplazar los círculos con iniciales por retratos. No subas fotos privadas a un repositorio público si no quieres que cualquiera pueda verlas.

## 7. Reiniciar votaciones
No reinicies la votación una vez abierta sin guardar primero los resultados. Si necesitas una prueba desde cero, en Supabase SQL Editor puedes ejecutar:

```sql
delete from public.votes;
update public.participants set has_voted = false, voted_at = null;
```

Esto borra los votos y devuelve a todos a “Pendiente”. Úsalo solo antes de la votación real o después de respaldar los resultados.

## Notas de seguridad
- La boleta se valida en una función de base de datos: una persona no puede enviar dos veces, no puede votarse a sí misma y no puede elegir un candidato de otro grupo en categorías adult/child.
- El navegador público solo puede leer el directorio de participantes y las categorías activas.
- Los votos solo son visibles para administradores autorizados.
- Para un control de identidad real, añade PIN único por participante; el bloqueo por nombre no evita que alguien seleccione el nombre de otra persona.
