# M6 C1 catalogue checks

Use the [race trial](https://zpanda20.github.io/Motorsport-World/?m6) to choose any combination. All trials use dry seed 27 and five laps. The season continues to use Hockenheim, Fuji and Spa.

## Scope

- Chrome drew all 1,221 model and road combinations in batches. The [grid checks](evidence/m6-matrix.json) verify the first works design on each pole grid, all three works designs per model at Hockenheim and one independent design per model at Hockenheim. They use the rendered road triangles for contact and check heading, WebGL errors and asset requests. The final row with &customer is the extra independent pass.
- The [race checks](evidence/m6-races.json) use a Lexus-led mixed grid with a shared pit call on lap two. Each row requires a distinct stop and exit for each of 20 cars. Hockenheim also runs works, customer and staggered grids. The checksums cover race simulation, independent of the camera.
- The [moving browser sample](evidence/m6-browser.json) covers Hockenheim and Brno. The full matrix covers static placement. Use npm run catalogue and npm run matrix with the development server as described in [README](../README.md).

## Models

The works column lists the Garage asset prefix. Each has variants 1, 2 and 3. The last column covers supplier selection and a saved winter reload for Gipfel.

| Model | Works prefix | Grid checks | Supplier |
| --- | --- | --- | --- |
| Mazda | mazda-motorsports | 33/33 | Pass |
| Lamborghini | lamborghini-squadra-corse | 33/33 | Pass |
| Peugeot | peugeot-sport | 33/33 | Pass |
| Volvo | volvo-motorsport | 33/33 | Pass |
| Polestar | polestar-factory-racing | 33/33 | Pass |
| Lynk & Co | lynk-co-racing | 33/33 | Pass |
| Renault | renault-racing | 33/33 | Pass |
| Alpine | alpine-racing | 33/33 | Pass |
| MG | mg-works | 33/33 | Pass |
| Wuling | wuling-racing | 33/33 | Pass |
| Mercedes | merc-factory-motorsports | 33/33 | Pass |
| Jaguar | jaguar-racing | 33/33 | Pass |
| Kia | kia-racing | 33/33 | Pass |
| BMW | bmw-works-racing | 33/33 | Pass |
| Toyota | toyota-gazoo-racing | 33/33 | Pass |
| Nissan | nismo | 33/33 | Pass |
| Honda | mugen-power | 33/33 | Pass |
| Citroën | citroen-racing | 33/33 | Pass |
| Maserati | maserati-corse | 33/33 | Pass |
| Alfa Romeo | alfa-corse | 33/33 | Pass |
| Aston Martin | aston-martin-amr | 33/33 | Pass |
| Dodge Viper | dodge-motorsports | 33/33 | Pass |
| Ford | ford-performance-racing | 33/33 | Pass |
| Porsche | porsche-motorsport | 33/33 | Pass |
| Audi | audi-sport | 33/33 | Pass |
| Lancia | hf-squadra-corse | 33/33 | Pass |
| Dacia | dacia-racing | 33/33 | Pass |
| Lotus | lotus-racing | 33/33 | Pass |
| BYD | byd-racing | 33/33 | Pass |
| Ferrari | scuderia-ferrari | 33/33 | Pass |
| McLaren | mclaren-racing | 33/33 | Pass |
| Cupra | cupra-racing | 33/33 | Pass |
| Mitsubishi | mitsubishi-motorsports | 33/33 | Pass |
| Lexus | lexus-racing | 33/33 | Pass |
| Subaru | subaru-world-racing | 33/33 | Pass |
| Volkswagen | volkswagen-motorsport | 33/33 | Pass |
| Hyundai | hyundai-n-motorsport | 33/33 | Pass |

## Layouts

The last column supplements the OpenStreetMap and Protomaps credit in the [source register](CONTRACTS.md). See [Parc Fermé notes](https://github.com/zPanda20/parc-ferme/blob/f937eef673ba7514c2c96cb8ea871cb43069e79f/docs/tracks.md) for details.

| Circuit | Models | Finished | Stops | Longest queue (s) | Terrain and data sources |
| --- | --- | --- | --- | --- | --- |
| Hockenheim | 37/37 | 20 | 20 | 8.80 | LGL, www.lgl-bw.de (dl-de/by-2-0) |
| Fuji | 37/37 | 20 | 20 | 12.70 | GSI Japan |
| Spa | 37/37 | 20 | 20 | 6.28 | Service public de Wallonie (CC BY 4.0) |
| Barcelona | 37/37 | 20 | 20 | 10.37 | scne.es / CNIG, turns 10–11 TracingInsights 2025 (Apache 2.0) (CC BY 4.0) |
| Monza | 37/37 | 20 | 20 | 13.85 | Regione Lombardia, road TracingInsights 2025 (Apache 2.0) (CC BY 4.0) |
| Watkins Glen – long | 37/37 | 20 | 20 | 16.27 | USGS |
| Watkins Glen – short | 37/37 | 20 | 20 | 11.67 | USGS |
| Kyalami | 37/37 | 20 | 20 | 9.85 | Copernicus DEM © DLR e.V. 2010–14 and © Airbus Defence and Space GmbH 2014–18 via EU and ESA |
| Le Mans | 37/37 | 20 | 20 | 9.52 | IGN (Licence Ouverte 2.0) |
| Valencia – Ricardo Tormo | 37/37 | 20 | 20 | 15.23 | scne.es / CNIG (CC BY 4.0) |
| Silverstone | 37/37 | 20 | 20 | 5.50 | © Environment Agency (OGL) |
| Portimão | 37/37 | 20 | 20 | 7.88 | Direção-Geral do Território (CC BY 4.0) |
| Nürburgring GP | 37/37 | 20 | 20 | 9.93 | © GeoBasis-DE / LVermGeoRP 2025 (dl-de/by-2-0) |
| Mugello | 37/37 | 20 | 20 | 11.53 | Regione Toscana, Mugello – Sieve (CC BY 4.0) |
| Red Bull Ring | 37/37 | 20 | 20 | 15.30 | BEV (CC BY 4.0) |
| Sachsenring | 37/37 | 20 | 20 | 6.18 | GeoSN (dl-de/by-2-0) |
| Norisring | 37/37 | 20 | 20 | 13.00 | Bayerische Vermessungsverwaltung (CC BY 4.0) |
| Montreal – Gilles Villeneuve | 37/37 | 20 | 20 | 7.73 | Natural Resources Canada (OGL Canada) |
| Mosport | 37/37 | 20 | 20 | 16.02 | Natural Resources Canada (OGL Canada) |
| Laguna Seca | 37/37 | 20 | 20 | 15.23 | USGS |
| Daytona – road course | 37/37 | 20 | 20 | 16.38 | USGS |
| Indianapolis – road course | 37/37 | 20 | 20 | 6.55 | USGS |
| Interlagos | 37/37 | 20 | 20 | 8.55 | Prefeitura Municipal de São Paulo 2017 via AWS (GPL 3.0) |
| Surfers Paradise | 37/37 | 20 | 20 | 11.65 | © Commonwealth of Australia, Geoscience Australia (CC BY 4.0) |
| Suzuka | 37/37 | 20 | 20 | 8.87 | GSI Japan and TracingInsights 2025 (Apache 2.0) |
| Mount Panorama | 37/37 | 20 | 20 | 8.83 | Copernicus DEM © DLR e.V. 2010–14 and © Airbus Defence and Space GmbH 2014–18 via EU and ESA and NASA SRTM |
| Imola | 37/37 | 20 | 20 | 10.32 | Regione Emilia-Romagna DTM RER 2022 (CC BY 4.0) |
| Chang | 37/37 | 20 | 20 | 14.02 | Copernicus DEM © DLR e.V. 2010–14 and © Airbus Defence and Space GmbH 2014–18 via EU and ESA |
| Long Beach | 37/37 | 20 | 20 | 11.95 | USGS |
| Cleveland | 37/37 | 20 | 20 | 7.08 | Flat · width from USGS |
| Dijon-Prenois | 37/37 | 20 | 20 | 17.40 | IGN LiDAR HD, BD ORTHO, BD TOPO (Licence Ouverte 2.0) |
| Enna-Pergusa | 37/37 | 20 | 20 | 11.67 | Regione Siciliana SITR 2012–13 (CC BY 4.0) |
| Brno | 37/37 | 20 | 20 | 10.78 | © ČÚZK DMR 5G, DMP 1G (CC BY 4.0) |

## Held back

No oval or ePrix layout is imported. Daytona and Indianapolis use the road courses, Montreal uses Gilles Villeneuve, Interlagos uses the GP layout and Long Beach uses the longer IndyCar layout. Charlotte Roval stays out pending a decision on mixed layouts. Monaco stays out because of ePrix overlap and unresolved terrain credits. The source test course and alternate team liveries are outside the trial. Brno reserves the last stall to leave enough room for release.
