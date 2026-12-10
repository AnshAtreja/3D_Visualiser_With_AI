# Inkspin

**Design merch in 3D, right in your browser.**

Inkspin is a 3D merch designer for a T-shirt, cap, mug, tote bag and gift box. Add your own images, text, or artwork that AI draws from a description. Drag your designs around on the 3D model, spin it to see every side, then export a mockup, a 360° video or print-ready files.

![Inkspin home page with a red T-shirt](assets/home.png)

## Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Configuration](#configuration)
- [AI image services](#ai-image-services)
- [How printing works](#how-printing-works)
- [3D models](#3d-models)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Tests](#tests)
- [Contributing](#contributing)

## Screenshots

**Designer.** Layers on the front and sleeve. The selected print shows its size, position and print quality.

![T-shirt designer with a badge and text on the front](assets/designer.png)

**Text.** Six fonts and any ink color, here on the back of the shirt.

![Text tool with a print on the back of the shirt](assets/text.png)

**Products.** Cap, mug, tote bag with an all-over pattern, and a gift box.

![Cap, mug, tote bag and box with prints](assets/products.png)

**On a phone.**

<img src="assets/mobile.png" alt="The designer on a phone" width="320">

## Features

### Design

- **Five products**, each with its own print areas, sized in inches like the real thing:

  | Product | Print areas |
  | --- | --- |
  | T-shirt | Front, back, left sleeve, right sleeve |
  | Cap | Front panel |
  | Mug | Wrap around the body |
  | Tote bag | Front, back |
  | Gift box | Lid, front |

- **Layers.** Add as many images and text items as you like to each print area. Move, resize and rotate them with sliders, or drag them directly on the 3D model. Reorder, duplicate and delete layers.
- **Text** in six fonts, in any color.
- **All-over pattern** behind everything. Repeat it at any size, or stretch it to fill each panel.
- **Product colors** from a swatch book or a custom color picker.
- **AI artwork.** Describe a design or a pattern and AI draws it. Recent results stay one click away. AI can be turned off (see [Configuration](#configuration)).
- **Background removal** for logos on a plain background.

### Workflow

- **Print quality check.** Each image shows its DPI at the printed size: sharp, fine, or blurry.
- **Undo and redo**, plus keyboard shortcuts:

  | Keys | Action |
  | --- | --- |
  | Ctrl/Cmd+Z | Undo |
  | Shift+Ctrl/Cmd+Z | Redo |
  | Arrow keys | Nudge the selected layer (hold Shift for bigger steps) |
  | Delete | Delete the selected layer |
  | Ctrl/Cmd+D | Duplicate the selected layer |

- **Autosave** in the browser, with a separate design for each product. When you switch product, Inkspin offers to copy your design across.
- **Works on phones** as well as desktops.

### Accounts

- **Sign up and sign in** with an email and password. Passwords are stored only as bcrypt hashes; the app keeps a signed token (JWT) for 7 days.
- **Save designs to your account** with the Save button, then reopen them from **My designs** on any browser that reaches the same server. Opening one keeps your previous design one Undo away.
- **Share a design by link** from **My designs**. Anyone with the link opens their own copy, without an account; the link always shows your latest save, and **Stop sharing** turns it off.
- **Workspaces** hold designs, brand kits and templates. Everyone has a personal one, and a club can create a shared one and invite members by email as **owner**, **editor** or **viewer**. Viewers look and comment; editors change and share; owners manage members.
- **Trash:** deleting a design moves it to the trash, where it can be restored for 30 days or deleted for good.
- **History:** each save keeps the previous version (the last 20), so you can go back to an earlier one.
- **Templates and copies:** mark a design as a template, and make copies of any design.
- **Brand kits:** a workspace keeps its colours, fonts and logo. Brand colours appear in the designer, and a logo can be added as a layer.
- **Comments:** members discuss a design in its comments.
- **Share links** can end after 1, 7 or 30 days, or never. You can make a new link, which stops the old one from working, or turn sharing off.
- **Account settings** let you change your password or delete your account, which also deletes your saved designs.
- **AI needs a sign-in**, and each account can make 30 images an hour (`AI_IMAGES_PER_HOUR`), so a public server can't be used to run up your API bill.

Accounts and designs are stored in PostgreSQL when the server has a `DATABASE_URL`. Without one, the server keeps everything in one JSON file (`server/data/db.json`), so it runs with no database to set up. See [PostgreSQL](#postgresql).

### Export

- **Mockup:** a PNG of the current view.
- **360° video:** a 5-second turntable in WebM.
- **Print files:** one transparent 300 DPI PNG per print area.

## Tech stack

| Part | Built with |
| --- | --- |
| `client/` | React 18, Vite, react-three-fiber, drei, three.js, valtio, Framer Motion, Tailwind CSS |
| `server/` | Node.js and Express. Sign-up and sign-in (bcrypt, JWT), saved designs in PostgreSQL or a JSON file, and AI image generation through the service you choose. |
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

   No key? Inkspin still works: images, text, layers and export all run in the browser. Only AI artwork needs the server.

3. Start the server and the client in two terminals:

   ```bash
   cd server && npm run dev
   ```

   ```bash
   cd client && npm run dev
   ```

4. Open <http://localhost:5173>.

## Configuration

### Client (`client/.env`)

Copy `client/.env.example` to `client/.env`, then restart `npm run dev` or rebuild.

| Variable | Default | What it does |
| --- | --- | --- |
| `VITE_ENABLE_AI` | `true` | Set to `false` (or `0`, `off`, `no`) to turn AI off. The AI tab is hidden, the app never calls the image server, and the home page and page title don't mention AI. Use this to host the client on its own. |
| `VITE_ENABLE_ACCOUNTS` | `true` | Set to `false` to hide sign-in, Save and My designs. With this and `VITE_ENABLE_AI` off, the client needs no server. |
| `VITE_API_URL` | unset | Address of the image server when it's hosted separately, for example `https://api.example.com`. |
| `VITE_API_PROXY` | `http://localhost:8080` | In development, where Vite forwards `/api` requests. |

### Server (`server/.env`)

Copy `server/.env.example` to `server/.env`.

| Variable | Default | What it does |
| --- | --- | --- |
| `IMAGE_PROVIDER` | unset | Which AI service to use: `cloudflare`, `gemini`, `openai` or `stability`. If unset, the server uses the first one in the table below that has a key. |
| Service keys | unset | See [AI image services](#ai-image-services). |
| `JWT_SECRET` | random per start | Secret that signs sign-in tokens. Set a long random value (`openssl rand -hex 32`) so sign-ins survive a restart. |
| `DATABASE_URL` | unset | PostgreSQL connection string, for example `postgres://user:password@host:5432/inkspin`. With it set, accounts and designs are stored in PostgreSQL. Add `?sslmode=require` when your host needs TLS. |
| `DATA_DIR` | `server/data` | Without `DATABASE_URL`: folder for `db.json`, the file holding accounts and saved designs. |
| `PORT` | `8080` | Port the server listens on. |
| `AI_IMAGES_PER_HOUR` | `30` | AI images one signed-in user can generate per hour. |
| `CORS_ORIGIN` | any site | Comma-separated list of sites allowed to call the server, for example `https://inkspin.example.com`. |

### PostgreSQL

Set `DATABASE_URL` to use PostgreSQL. Any PostgreSQL 13 or newer works: one on your machine, one in Docker, or a hosted service such as Neon, Railway or Amazon RDS. The server creates its two tables (`users` and `designs`) the first time it connects, and does nothing harmful if they already exist.

To run one locally with Docker:

```bash
docker run --name inkspin-db -e POSTGRES_PASSWORD=change-me -p 5432:5432 -d postgres:16
```

Then put this in `server/.env`:

```bash
DATABASE_URL=postgres://postgres:change-me@localhost:5432/postgres
```

Restart the server. It prints `Accounts and saved designs: PostgreSQL (…)`, and <http://localhost:8080/api/health> answers `"storage":"postgres"`. If it can't connect, the health check and the sign-up screen say why: a wrong password, a database name that doesn't exist, or a host that can't be reached.

For a deployed server, for example on Vercel, use a hosted PostgreSQL and its connection string, with `?sslmode=require` at the end if the host asks for TLS. Set `DATABASE_URL` in the host's project settings, not in the repository.

Accounts saved in the JSON file aren’t copied across automatically. There is no tool for that yet, so sign up again after switching.


## AI image services

Inkspin's server can use any of these services. Put the key for one of them in `server/.env`.

| Service | Keys in `server/.env` | Cost | Notes |
| --- | --- | --- | --- |
| Cloudflare Workers AI (FLUX.1 schnell) | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN` | Free daily allowance | Fast. A good place to start. |
| Google Gemini | `GEMINI_API_KEY` | Limited free tier, then paid | Get a key from Google AI Studio. Follows prompts well. |
| OpenAI (`gpt-image-1`) | `OPENAI_API_KEY` | Paid | Best quality. Logos come back with a transparent background. |
| Stability AI | `STABILITY_API_KEY` | Paid credits | Strong at illustration styles. |

Each service also takes an optional model setting; see `server/.env.example`.

The server has two routes: `GET /api/img/status` reports whether a service is set up, and `POST /api/img/generate` takes `{ prompt, type }` and returns the image.

## How printing works

Each product has one 2048 px texture that holds all of its print areas (`client/src/print/compose.js`). Inkspin paints it in this order:

1. the product color
2. the all-over pattern
3. each layer, clipped to its print area

The 3D model shows that texture, so artwork follows the shape of the product. The same drawing code renders the 300 DPI print files.

`client/src/config/products.js` describes every product: its model, its print areas as rectangles on the texture, and their size in inches.

- **T-shirt:** uses the sewing-pattern UVs (texture coordinates) that come with its model.
- **Other products:** get print UVs computed when they load (`client/src/canvas/uv.js`). Each product's `mapUV` function sends every triangle either to a print area or to a plain-color corner, based on its position and which way it faces.

## 3D models

The cap, mug, tote bag and box in `client/public/models/` were made with [Forma](https://github.com/47thtechcorner/RayCodes_Forma), a text-to-CAD tool. Their sources are in `models/forma/`. To rebuild one, for example the mug:

```bash
npx -p forma-3d forma eval --scene --out client/public/models/mug.glb models/forma/mug.forma
```

Forma builds solid, hard-edged shapes, so it suits rigid products. Clothing such as a hoodie, long-sleeve shirt or trousers needs a garment model with sewing-pattern UVs: make one in Blender, Marvelous Designer or CLO, or download one under a suitable licence. It plugs in the same way the T-shirt does: add it to `products.js` with the rectangles of its panels.

## Project structure

```text
client/
  public/models/      3D models (.glb)
  src/
    canvas/           3D scene: camera, product model, print UVs
    components/       Tool panels, buttons, icons, export menu
    config/           Products, colors, fonts, feature switches, API calls
    pages/            Home and designer
    print/            Texture painting, image and font loading, exports
    store/            Design state, undo/redo, autosave
server/
  app.js              Express app: routes, CORS, errors
  index.js            Local server; api/index.js is the Vercel entry
  store/              Storage for users and designs: PostgreSQL or a JSON file
  db/schema.js        Creates the PostgreSQL tables
  middleware.js       Sign-in check (JWT) and error handling
  routes/auth.js      /api/auth/register, /login, /me, /password
  routes/designs.js   /api/designs: list, save, open, update, delete, share
  routes/imgAPI.js    /api/img/status and /api/img/generate
  routes/shared.js    /api/shared/:shareId, the public view of a shared design
  providers/          One file per AI image service
  test/               Automated server tests
models/forma/         Forma sources for the cap, mug, tote bag and box
assets/               README screenshots
```

## Scripts

| Folder | Command | What it does |
| --- | --- | --- |
| `client` | `npm run dev` | Start the app with hot reload |
| `client` | `npm run build` | Production build into `client/dist` |
| `client` | `npm run lint` | Check the code with ESLint |
| `server` | `npm run dev` | Start the server and restart it on changes |
| `server` | `npm start` | Start the server |
| `server` | `npm test` | Run the server tests |

## Tests

`npm test` in `server/` runs 49 tests with Node's built-in test runner in about two seconds. They cover sign-up and sign-in, sign-in tokens, saving, opening and sharing designs, changing the password and deleting the account, keeping each user's designs private, input checks, the design, sign-in and AI limits, security headers, the health check and error answers.

The account and design tests run twice: once with the JSON file and once with PostgreSQL. The PostgreSQL run needs a server you can create databases on. Point `TEST_DATABASE_URL` at it, and the tests create and then drop a temporary database of their own:

```bash
TEST_DATABASE_URL=postgres://postgres:change-me@localhost:5432/postgres npm test
```

Without `TEST_DATABASE_URL`, the PostgreSQL tests are skipped and the rest still run. The tests never read `server/.env` and use a temporary data folder.

## Deploying

See [DEPLOY.md](DEPLOY.md) for a free setup: the client on Vercel, the API on Render (from `server/Dockerfile`) and the database on Neon.

## Contributing

Contributions are welcome. Open an issue or a pull request.
