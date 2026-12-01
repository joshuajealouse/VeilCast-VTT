# main.js Flow Diagram

`assets/js/main.js` is the application's composition root: it imports shared state and
modules, creates the subsystem instances, wires DOM events, and coordinates canvas
rendering and persistence.

## Architecture and startup

```mermaid
flowchart TB
    A[index.html DOM and canvases] --> B[main.js IIFE]
    B --> C[Import state and modules]
    C --> D[Resolve theme palette]
    D --> E[Create UI and context helpers]
    E --> F[Initialize domain subsystems]

    subgraph SharedState["Shared state"]
        S[(S: session/UI state)]
        LIB[(LIB: scene library)]
        CAMP[(CAMP: campaigns)]
        T[(T: table window)]
    end

    C --> SharedState
    SharedState --> F

    subgraph Subsystems["Specialized systems"]
        EFFECTS[Effect catalog and effect list]
        CAMPAIGN[Campaign and players]
        COMBAT[Combat and initiative]
        SCENE[Scene library and UVTT import]
        WALLS[Walls and occlusion]
        VISION[Vision and fog]
        TOKENS[Tokens]
        TABLE[Table view]
        HISTORY[Undo/redo history]
        SELECTION[Selection and handles]
        RENDER[Renderer]
    end

    F --> Subsystems

    Subsystems --> G[Bind DOM/tab controllers]
    Subsystems --> H[Bind keyboard and PWA controllers]
    G --> I[Bind map pointer and wheel interaction]
    H --> I
    I --> J[startApplication]

    J --> K[Open IndexedDB]
    K -->|available| L[Load app, campaign, scenes, and settings]
    K -->|unavailable| M[Render with storage notice]
    L --> N[Migrate stored records]
    N --> O[Restore active campaign and scene]
    O --> P[Load effect catalog]
    P --> Q[Select scene and fit view]
    M --> R[Initial draw]
    Q --> R
```

## Runtime control flow

```mermaid
sequenceDiagram
    participant User
    participant DOM as DOM controls
    participant Interaction as bindMapInteraction
    participant State as S / LIB / CAMP
    participant Systems as Domain systems
    participant History
    participant Storage as IndexedDB
    participant Renderer

    User->>DOM: Click, key, pointer, or tab control
    DOM->>Interaction: Forward canvas event or call bound action
    Interaction->>State: Read active tool, scene, view, and selection
    Interaction->>Systems: Apply tool-specific operation

    alt Shape or fog edit
        Systems->>Systems: Update draft or scene data
        Systems->>History: Push undo snapshot
        Systems->>State: Mark scene/fog/app data dirty
    else Wall edit
        Systems->>History: Push wall snapshot
        Systems->>Systems: Recalculate vision
        Systems->>State: Mark scene dirty
    else Token move
        Systems->>Systems: Move token
        Systems->>Systems: Recalculate vision when required
        Systems->>State: Mark scene/campaign data dirty
    else Selection or view
        Systems->>State: Update selection, zoom, pan, or pinned state
    end

    Systems->>Renderer: draw()
    Renderer->>State: Read scene and UI state
    Renderer->>Renderer: Render DM canvas and table window

    loop Animation and periodic redraw
        Renderer->>State: Check pings, fades, and active animations
        State-->>Renderer: Return dirty render state
        Renderer->>Renderer: draw()
    end

    State->>Storage: Flush dirty scene, fog, app, or campaign data
    Storage-->>State: Persist result
```

## Drawing pipeline

```mermaid
flowchart LR
    DRAW[draw in main.js] --> SINGLE[Renderer.renderScene]
    DRAW --> TABLE[Table-view draw]

    SINGLE --> BASE[Canvas background and active map image]
    BASE --> GRID[Optional grid]
    GRID --> FOG[Scene fog canvas]
    FOG --> SHAPES[Shapes, drafts, labels, handles]
    SHAPES --> LIGHTS[Lights]
    LIGHTS --> VISION[Vision polygon]
    VISION --> WALLS[Wall segments and selection]
    WALLS --> TOKENS[Player tokens]
    TOKENS --> OVERLAY[Pings, pointer, initiative HUD]

    TABLE --> TABLEFILTER[Apply table DPI/filter settings]
    TABLEFILTER --> TABLESCENE[Render selected scene for player view]
```

## Main state and persistence boundaries

- `S` contains active UI and interaction state: tool, selection, draft, view, fog mode,
  snapping, campaign initiative state, and table options.
- `LIB` contains the loaded scene records and the active scene index.
- `CAMP` contains the campaign list and active campaign ID.
- `T` contains the secondary table-window handle and display settings.
- Scene mutations mark the scene or fog dirty through `touchScene()` and `touchFog()`.
- Campaign/player mutations mark campaign state dirty through `touchCampaign()`.
- UI preferences and app settings mark app state dirty through `touchState()`.
- `createAppStorage` and `StorageRepository` centralize IndexedDB reads/writes and
  migrations. The app remains usable in memory when IndexedDB is unavailable.
- `createHistorySystem` provides scene-aware undo/redo; wall, token, shape, fog, and
  combat operations push snapshots before changing state.

## Extracted controller modules

- `theme-controller.js` resolves palettes and applies themes/UI scale.
- `fog-controller.js` owns fog painting, reset, reveal/hide-all, and fog mode controls.
- `selection-actions.js` owns selection deletion, duplication, ordering, pinning,
  wall deletion, and history button state.
- `map-tool-controls.js` binds measurement, snapping, wall, token, and visibility controls.
- `pinning-controller.js` owns the effect-to-player pinning workflow.
- `map-view.js` owns resize, framing, zoom, scale-bar updates, and the animation loop.
- `wall-system.js` owns wall geometry, hit-testing, segment state, drawing, and mutations.

`main.js` remains the composition and startup root, while these modules own direct
DOM handlers and domain-specific behavior.
