# 🚀 Pasos Rápidos para Empaquetar con Tauri

## ✅ Cambios Ya Aplicados

Tu aplicación YA está lista para Tauri. Los cambios de persistencia ya están implementados:

- ✅ Detecta automáticamente si está en Tauri
- ✅ Guarda datos en AppData (Windows)
- ✅ Mantiene compatibilidad con navegador web

## 📋 Pasos para Empaquetar (Primera Vez)

### 1. Instalar Rust (solo una vez)
```bash
# Windows - Descargar desde:
https://rustup.rs/

# O con winget:
winget install Rustlang.Rust.GNU
```

### 2. Crear estructura Tauri
```bash
npm install -g @tauri-apps/cli
npm install --save-dev @tauri-apps/cli

# Inicializar Tauri en tu proyecto
npm run tauri init
```

Durante `tauri init`, responde:
- App name: `SPC Crimping System`
- Window title: `SPC Crimping System`
- Web assets path: `../dist`
- Dev server URL: `http://localhost:8080`
- Frontend dev command: `npm run dev`
- Frontend build command: `npm run build`

### 3. Copiar configuración
```bash
# Copia el contenido de tauri.conf.example.json a:
# src-tauri/tauri.conf.json
```

### 4. Crear iconos (opcional)
Coloca tus iconos en `src-tauri/icons/`
- Necesitas: 32x32.png, 128x128.png, icon.ico (Windows)

### 5. Probar en modo desarrollo
```bash
npm run tauri dev
```

### 6. Empaquetar para Windows
```bash
npm run tauri build
```

El instalador estará en:
```
src-tauri/target/release/bundle/msi/
src-tauri/target/release/bundle/nsis/
```

## 🔍 Verificar que Funciona

1. Abre la app empaquetada
2. Crea un usuario, agrega mediciones
3. **Cierra completamente la app**
4. Abre la app de nuevo
5. ✅ Los datos deben estar ahí!

## 📂 Ubicación de la Base de Datos

Windows:
```
C:\Users\[TuUsuario]\AppData\Roaming\com.spc.crimpingsystem\spc_database.txt
```

## ⚠️ Problemas Comunes

### "Failed to load database" al reiniciar
**Causa**: Permisos de filesystem no configurados
**Solución**: Verifica que `tauri.conf.json` tenga:
```json
"fs": {
  "readFile": true,
  "writeFile": true,
  "scope": ["$APPDATA/*"]
}
```

### App no inicia en Windows
**Causa**: Falta Visual C++ Redistributable
**Solución**: Instalar desde https://aka.ms/vs/17/release/vc_redist.x64.exe

### No detecta Tauri API
**Causa**: Ejecutando con `npm run dev` en lugar de `npm run tauri dev`
**Solución**: Siempre usar `npm run tauri dev` para desarrollo

## 💾 Backup de Datos

Para hacer backup manual:
```bash
# La base de datos está en:
%APPDATA%\com.spc.crimpingsystem\spc_database.txt

# Simplemente copia ese archivo a un lugar seguro
```

## 🔄 Actualizar la App

1. Cambia la versión en `src-tauri/tauri.conf.json`
2. Ejecuta `npm run tauri build`
3. Distribuye el nuevo instalador
4. La base de datos se mantiene al actualizar ✅

## 📝 Scripts Útiles

Agrega a `package.json`:
```json
{
  "scripts": {
    "tauri": "tauri",
    "tauri:dev": "tauri dev",
    "tauri:build": "tauri build",
    "tauri:build:debug": "tauri build --debug"
  }
}
```

## 🎯 Siguiente Paso

```bash
npm run tauri init
```

¡Y listo! Tu app estará lista para empaquetar.
