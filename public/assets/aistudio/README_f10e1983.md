# Barrio Zaracay — Santo Domingo, Ecuador

Paquete de referencias para un gemelo digital. No contiene fotografías descargadas: el entorno de creación no dispone de acceso directo a sus archivos. Se comprobaron visualmente las cuatro primeras referencias; la del parque se identificó en Wikimedia; las dos últimas URL no pudieron verificarse. El parque, la peatonal y El Colono son contexto urbano, no cobertura comprobada del barrio residencial.

## Windows PowerShell 7

Extrae el ZIP y abre PowerShell en la carpeta extraída:

```powershell
pwsh -NoProfile -File ./descargar.ps1
```

Para consultar y descargar fotos georreferenciadas de Mapillary, si hay cobertura, crea un token en https://www.mapillary.com/developer y ejecuta:

```powershell
$env:MAPILLARY_TOKEN = 'TU_TOKEN'
pwsh -NoProfile -File ./descargar.ps1 -Mapillary -MaxImages 500
```

El script no se pudo probar contra los servidores remotos. No garantiza cantidad de imágenes ni disponibilidad. Si la API rechaza el área, subdivídela en rectángulos menores. El área GeoJSON de aproximadamente 1,1 × 1,1 km es una ventana de búsqueda provisional centrada en el punto OSM, no un polígono oficial ni una delimitación confirmada de los cinco sectores. Ajustar a cartografía municipal. Las fotos de prensa no tienen licencia abierta confirmada; obtener autorización antes de reutilizarlas en aplicaciones o entrenamiento. Consultar condiciones y atribución de Mapillary y Commons. Las fotografías históricas no representan necesariamente el estado actual. Para fotogrametría métrica se necesitan capturas recientes con solape, poses y escala.
