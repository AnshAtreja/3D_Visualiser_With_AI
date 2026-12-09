# 3D Visualizer with AI

Design merch in 3D in the browser: a T-shirt, cap, mug, tote bag and gift box. Pick a product and a color, add images, text or AI-drawn designs to its print areas, drag them around right on the model, then export a mockup, a 360° video or print-ready files.

## Features

- **Real print areas.** Each product has named print areas (shirt front, back and both sleeves; mug wrap; cap front; tote front and back; box lid and front) with their real size in inches. Art is painted onto the model's texture, so it follows the surface instead of being projected through it.
- **Layers.** Any number of image and text layers per print area. Move, resize and rotate with sliders, or drag a print directly on the 3D model. Reorder, duplicate and delete.
- **Text** in six fonts with any ink color.
- **All-over pattern** behind everything, repeated at any size or stretched to fill each panel.
- **AI images** for designs and patterns, with a history of recent results.
- **Print quality check** that shows each image's DPI at its printed size.
- **Undo and redo** (Ctrl/Cmd+Z, Shift+Ctrl/Cmd+Z), arrow-key nudging, Delete and Ctrl/Cmd+D.
- **Autosave** to the browser (IndexedDB), one design per product, and an offer to copy your design when you switch product.
- **Export** a PNG mockup, a 5-second 360° WebM video, or one 300 DPI transparent PNG per print area.

The app has two parts:

- `client/`: React, Vite, react-three-fiber and Tailwind.
- `server/`: a small Express API that turns a text prompt into an image through the AI image service you choose.

## Images

![Screenshot1](assets/img1.png)
![Screenshot2](assets/img2.png)
![Screenshot3](assets/img3.png)

## Setup

You need Node.js 18 or newer.

```sh
git clone https://github.com/AnshAtreja/3D_Visualiser_With_AI.git
cd 3D_Visualiser_With_AI

cd client && npm install
cd ../server && npm install
cp .env.example .env   # then add one API key, see below
```

## Run it

In two terminals:

```sh
cd server && npm run dev     # http://localhost:8080
```

```sh
cd client && npm run dev     # http://localhost:5173
```

In development, Vite forwards `/api` requests to the server. If you host the client and server separately, build the client with `VITE_API_URL=https://your-server.example.com`.

## AI image services

ClipDrop's text-to-image API is no longer an option, so the server talks to any of these. Put the key for one of them in `server/.env`. With `IMAGE_PROVIDER` unset, the first one that has a key is used.

| Service | `.env` keys | Cost | Notes |
| --- | --- | --- | --- |
| Cloudflare Workers AI (FLUX.1 schnell) | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Free daily allowance | Good default for a hobby project. Fast. |
| Google Gemini | `GEMINI_API_KEY` | Free tier may be limited, then paid | Key from Google AI Studio. Good at following prompts. |
| OpenAI (`gpt-image-1`) | `OPENAI_API_KEY` | Paid | Logos come back with a transparent background. Best quality. |
| Stability AI | `STABILITY_API_KEY` | Paid credits | The company behind ClipDrop's text-to-image. Closest match to the old behaviour. |

Each service also accepts an optional model override (see `server/.env.example`).

When the service returns a logo on a plain white or flat background, the client removes that background before putting the logo on the product. You can turn this off in the Upload and AI panels.

## How printing works

All of a product's print areas live on one 2048 px texture (`client/src/print/compose.js`). The compositor fills it with the product color, draws the pattern, then each layer clipped to its print area, and the 3D model shows that texture. The same drawing code renders the print files at 300 DPI.

`client/src/config/products.js` describes every product: its model, print areas as texture rectangles, and their size in inches. The T-shirt uses the sewing-pattern UVs that come with its model. The other models get print UVs computed when they load (`client/src/canvas/uv.js`): each product's `mapUV` sends every triangle to a print area or to a plain-color corner, by its position and normal.

## 3D models

The cap, mug, tote and box in `client/public/models/` were generated with [Forma](https://github.com/47thtechcorner/RayCodes_Forma), a text-to-CAD tool. Their sources are in `models/forma/`. To rebuild one:

```bash
npx forma-3d eval --scene --out client/public/models/mug.glb models/forma/mug.forma
```

Forma builds solid, hard-surface shapes, so it suits rigid products. Clothing such as hoodies, long sleeves or trousers needs a garment model with sewing-pattern UVs, made in a tool like Blender, Marvelous Designer or CLO, or downloaded under a suitable license. Such a model drops in like the T-shirt: add it to `products.js` with its panel rectangles.

## Scripts

| Folder | Command | What it does |
| --- | --- | --- |
| `client` | `npm run dev` | Start the app with hot reload |
| `client` | `npm run build` | Production build into `client/dist` |
| `client` | `npm run lint` | ESLint |
| `server` | `npm run dev` | Start the API and restart on changes |
| `server` | `npm start` | Start the API |

## Contributing

Contributions are welcome! Please open an issue or submit a pull request.
