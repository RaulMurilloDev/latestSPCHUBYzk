# Configuración de Tauri para App de Escritorio

## ✅ Cambios Implementados

La aplicación ahora usa **persistencia nativa de Tauri** en lugar de localStorage. Esto asegura que los datos persistan correctamente entre reinicios de la app de escritorio.

### Cómo Funciona

1. **Detección Automática**: El código detecta si está corriendo en Tauri o en navegador web
2. **Tauri AppData**: Guarda la base de datos en el directorio AppData del sistema operativo
3. **Fallback a localStorage**: Si no está en Tauri, usa localStorage (para desarrollo web)

### Ubicación de la Base de Datos en Windows

Cuando empaquetas con Tauri, la base de datos se guarda en:
```
C:\Users\[TuUsuario]\AppData\Roaming\[com.tuapp.nombre]\spc_database.txt
```

## 📋 Prerrequisitos para Empaquetar con Tauri

### 1. Instalar Rust
```bash
# Descargar e instalar desde: https://rustup.rs/
# O usar winget en Windows 11:
winget install Rustlang.Rust.GNU
```

### 2. Instalar Tauri CLI
```bash
npm install -g @tauri-apps/cli
# o
cargo install tauri-cli
```

## 🔧 Configuración de Tauri

### Archivo `src-tauri/tauri.conf.json` (Configuración Mínima)

```json
{
  "build": {
    "beforeDevCommand": "npm run dev",
    "beforeBuildCommand": "npm run build",
    "devPath": "http://localhost:5173",
    "distDir": "../dist"
  },
  "package": {
    "productName": "SPC Crimping System",
    "version": "1.0.0"
  },
  "tauri": {
    "allowlist": {
      "all": false,
      "fs": {
        "all": false,
        "readFile": true,
        "writeFile": true,
        "scope": ["$APPDATA/*"]
      }
    },
    "bundle": {
      "active": true,
      "targets": "all",
      "identifier": "com.spc.crimpingsystem",
      "icon": [
        "icons/32x32.png",
        "icons/128x128.png",
        "icons/128x128@2x.png",
        "icons/icon.icns",
        "icons/icon.ico"
      ]
    },
    "security": {
      "csp": null
    },
    "windows": [
      {
        "fullscreen": false,
        "resizable": true,
        "title": "SPC Crimping System",
        "width": 1280,
        "height": 720,
        "minWidth": 800,
        "minHeight": 600
      }
    ]
  }
}
```

## 🚀 Comandos para Empaquetar

### Desarrollo (Modo Dev)
```bash
npm run tauri dev
```

### Empaquetar para Windows
```bash
npm run tauri build
```

El instalador se generará en: `src-tauri/target/release/bundle/`

## 📦 Estructura de Proyecto con Tauri

```
tu-proyecto/
├── src/                    # Tu código React actual
├── dist/                   # Build de Vite (generado)
├── src-tauri/
│   ├── Cargo.toml         # Configuración de Rust
│   ├── tauri.conf.json    # Configuración de Tauri
│   ├── src/
│   │   └── main.rs        # Código Rust principal
│   ├── icons/             # Iconos de la app
│   └── target/            # Binarios compilados (generado)
└── package.json
```

## 🔒 Permisos del Filesystem

En `tauri.conf.json`, configuramos:

```json
"fs": {
  "readFile": true,
  "writeFile": true,
  "scope": ["$APPDATA/*"]
}
```

Esto permite:
- ✅ Leer archivos del AppData
- ✅ Escribir archivos al AppData
- ❌ No permite acceso a todo el sistema (seguridad)

## 🐛 Troubleshooting

### Problema: "Database not persisting after restart"
**Solución**: Asegúrate de que los permisos de filesystem estén configurados correctamente en `tauri.conf.json`

### Problema: "Error loading database: Permission denied"
**Solución**: Verifica que el scope incluya `$APPDATA/*`

### Problema: "Tauri API not available"
**Solución**: 
1. Verifica que estés ejecutando con `npm run tauri dev` o `npm run tauri build`
2. No uses `npm run dev` normal (no incluye Tauri)

### Ver logs en app empaquetada
Los logs de consola aparecen en:
```
Windows: C:\Users\[Usuario]\AppData\Roaming\[app-name]\logs\
```

## 📝 Scripts de package.json Recomendados

Agrega a tu `package.json`:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "tauri": "tauri",
    "tauri:dev": "tauri dev",
    "tauri:build": "tauri build"
  }
}
```

## 🎯 Ventajas de Esta Implementación

1. ✅ **Persistencia Real**: Los datos sobreviven reinicios de la app
2. ✅ **Sin Internet**: Funciona 100% offline
3. ✅ **Backup Fácil**: Solo copiar `spc_database.txt` del AppData
4. ✅ **Desarrollo Simple**: Sigue funcionando en navegador con localStorage
5. ✅ **No Requiere Servidor**: Todo es local

## 📂 Backup Manual de la Base de Datos

Para hacer backup manualmente:

1. Cierra la aplicación
2. Ve a: `C:\Users\[TuUsuario]\AppData\Roaming\com.spc.crimpingsystem\`
3. Copia el archivo `spc_database.txt`
4. Guárdalo en un lugar seguro

Para restaurar: reemplaza el archivo `spc_database.txt` con tu backup.

## 🔄 Migración de localStorage a Tauri

Si ya tienes datos en localStorage del navegador:

1. Abre la app en el navegador
2. Abre DevTools → Console
3. Ejecuta: `localStorage.getItem('spc_database')`
4. Copia el resultado
5. En la app de Tauri, pega ese valor en `spc_database.txt` en AppData

## 📞 Soporte

Si tienes problemas con la configuración de Tauri:
- Documentación oficial: https://tauri.app/
- Guía de inicio: https://tauri.app/v1/guides/getting-started/setup/
