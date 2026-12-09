# 3D Visualizer with AI

Design merch in 3D, right in the browser. Choose a T-shirt, cap, mug, tote bag or gift box. Add your own images, text, or designs that AI draws from a description. Drag them around on the model, then export a mockup, a 360° video or print-ready files.

![Home page with a red T-shirt](assets/home.png)

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [AI image services](#ai-image-services)
- [Turning AI off](#turning-ai-off)
- [How printing works](#how-printing-works)
- [3D models](#3d-models)
- [Project structure](#project-structure)
- [Scripts](#scripts)

## Screenshots

**Designer.** Layers on the front and sleeve. The selected print shows its size, position and print quality.

![T-shirt designer with a badge and text on the front](assets/designer.png)

**Text.** Six fonts and any ink color. Here the print area is the back of the shirt.

![Text tool with a print on the back of the shirt](assets/text.png)

**Products.** Cap, mug, tote bag with an all-over pattern, and a gift box.

![Cap, mug, tote bag and box with prints](assets/products.png)

**On a phone.**

<img src="assets/mobile.png" alt="The designer on a phone" width="320">

## Features

- **Real print areas.** Each product has named print areas, each with its real size in inches:
  - T-shirt: front, back and both sleeves
  - Mug: a wrap around the body
  - Cap: front panel
  - Tote bag: front and back
  - Box: lid and front

  Artwork is painted onto the model's surface, so it follows the shape instead of being projected through it.
- **Layers.** Add as many images and text items as you like to each print area. Move, resize and rotate them with sliders, or drag a print directly on the 3D model. Reorder, duplicate and delete layers.
- **Text** in six fonts, in any color.
- **All-over pattern** behind everything. Repeat it at any size, or stretch it to fill each panel.
- **AI images** for designs and patterns, with a history of recent results.
- **Background removal** for logos on a plain background.
- **Print quality check.** Shows each image's DPI at its printed size.
- **Undo and redo.** Keyboard shortcuts:

  | Keys | Action |
  | --- | --- |
  | Ctrl/Cmd+Z | Undo |
  | Shift+Ctrl/Cmd+Z | Redo |
  | Arrow keys | Nudge (hold Shift for bigger steps) |
  | Delete | Delete the selected layer |
  | Ctrl/Cmd+D | Duplicate the selected layer |

- **Autosave** in the browser, with a separate design for each product. When you switch product, it offers to copy your design across.
- **Export:**
  - a PNG mockup
  - a 5-second 360° WebM video
  - one transparent 300 DPI PNG per print area

## Tech stack

| Part | Built with |
| --- | --- |
| `client/` | React 18, Vite, react-three-fiber, drei, three.js, valtio, Framer Motion, Tailwind CSS |
| `server/` | Node.js and Express. A small API that turns a text prompt into an image through the AI service you choose. |
| `models/forma/` | [Forma](https://github.com/47thtechcorner/RayCodes_Forma) sources for the cap, mug, tote bag and box |

## Getting started

You need [Node.js](https://nodejs.org) 18 or newer.

1. Clone the repo and install both parts:

   ```bash
   git clone https://github.com/AnshAtreja/3D_Visualiser_With_AI.git
   cd 3D_Visualiser_With_AI
   cd client && npm install
   cd ../server && npm install
   ```

2. Create the server's settings file, then add a key for one AI service (see [AI image services](#ai-image-services)):

   ```bash
   cp .env.example .env
   ```

   Without a key the app still works: upload, text, layers and export all run in the browser. Only the AI tab needs the server.

   To hide the AI features completely, see [Turning AI off](#turning-ai-off).

3. Start the server and the client in two terminals:

   ```bash
   cd server && npm run dev
   ```

   ```bash
   cd client && npm run dev
   ```

4. Open <http://localhost:5173>.

In development, Vite forwards `/api` requests to the server on port 8080. If you host the client and server separately, build the client with `VITE_API_URL` set to the server's address.

## AI image services

The original ClipDrop text-to-image API is no longer available. The server now works with any of the services below. Put the key for one of them in `server/.env`. If `IMAGE_PROVIDER` is unset, the server uses the first service in this table that has a key.

| Service | Keys in `server/.env` | Cost | Notes |
| --- | --- | --- | --- |
| Cloudflare Workers AI (FLUX.1 schnell) | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Free daily allowance | Fast. A good default for a student project. |
| Google Gemini | `GEMINI_API_KEY` | Limited free tier, then paid | Get a key from Google AI Studio. Follows prompts well. |
| OpenAI (`gpt-image-1`) | `OPENAI_API_KEY` | Paid | Best quality. Logos come back with a transparent background. |
| Stability AI | `STABILITY_API_KEY` | Paid credits | Made by the company behind ClipDrop, so closest to the old results. |

Each service also accepts an optional model setting; see `server/.env.example`.

## Turning AI off

The client has one setting for this. Create `client/.env` (or copy `client/.env.example`) and set:

```bash
VITE_ENABLE_AI=false
```

Restart `npm run dev`, or rebuild for production. With AI off:

- the AI tab is hidden
- the app never calls the image server, so you can host the client without it
- the home page and page title no longer mention AI

Leave it unset, or set it to `true`, to turn AI back on. It also accepts `0`, `off` and `no` for off.

## How printing works

Each product has one 2048 px texture that holds all of its print areas (`client/src/print/compose.js`). The app paints it in this order:

1. the product color
2. the all-over pattern
3. each layer, clipped to its print area

The 3D model shows that texture. The same drawing code renders the 300 DPI print files.

`client/src/config/products.js` describes every product: its model, its print areas as rectangles on the texture, and their size in inches.

- **T-shirt:** uses the sewing-pattern UVs (texture coordinates) that come with its model.
- **Other products:** get print UVs computed when they load (`client/src/canvas/uv.js`). Each product's `mapUV` function sends every triangle either to a print area or to a plain-color corner, based on its position and which way it faces.

## 3D models

The cap, mug, tote bag and box in `client/public/models/` were made with [Forma](https://github.com/47thtechcorner/RayCodes_Forma), a text-to-CAD tool. Their sources are in `models/forma/`. To rebuild one, for example the mug:

```bash
npx -p forma-3d forma eval --scene --out client/public/models/mug.glb models/forma/mug.forma
```

Forma builds solid, hard-edged shapes, so it suits rigid products. It can't make clothes. A hoodie, long-sleeve shirt or trousers needs a garment model with sewing-pattern UVs: make one in Blender, Marvelous Designer or CLO, or download one under a suitable licence. It plugs in the same way the T-shirt does: add it to `products.js` with the rectangles of its panels.

## Project structure

```text
client/
  public/models/      3D models (.glb)
  src/
    canvas/           3D scene: camera, product model, print UVs
    components/       Tool panels, buttons, icons, export menu
    config/           Products, colors, fonts, API calls
    pages/            Home and designer
    print/            Texture compositor, image and font loading, exports
    store/            Design state, undo/redo, autosave
server/
  providers/          One file per AI image service
  routes/imgAPI.js    /api/img/status and /api/img/generate
models/forma/         Forma sources for the cap, mug, tote and box
```

## Scripts

| Folder | Command | What it does |
| --- | --- | --- |
| `client` | `npm run dev` | Start the app with hot reload |
| `client` | `npm run build` | Production build into `client/dist` |
| `client` | `npm run lint` | Check the code with ESLint |
| `server` | `npm run dev` | Start the API and restart it on changes |
| `server` | `npm start` | Start the API |

## Contributing

Contributions are welcome. Open an issue or a pull request.
