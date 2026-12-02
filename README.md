# GRADE · Excavator Simulator

GRADE is an open-ended, first-person excavator sandbox. Operate four tracked excavators on seeded country, city, quarry and coastal worksites. Cut and dump soil, break rock, bore post holes, compact fill or move materials. The browser saves each worksite's terrain, materials and machine state locally.

## Operate

| Function | Keyboard | Xbox controller (ISO) |
| --- | --- | --- |
| Swing / stick | A and D / W and S | Left stick |
| Bucket / boom | Left and Right / Up and Down | Right stick |
| Tracks forward | Q and E | LT and RT, independently |
| Tracks reverse | Z and C | LB and RB, optionally with the corresponding trigger |
| Rotate / tilt coupler | J and L / I and K | Hold X and move the right stick |
| Auxiliary hydraulics | Space | A |
| Change view | V | B |
| Recenter camera | Home | View |
| Machine Yard | G | Y |
| Site Select | M | D-pad up |
| Controls | H | D-pad down |

Drag the 3D view to look around. On touchscreens, use the two on-screen joysticks, track pedals, AUX and TILT. Settings include ISO and SAE lever patterns, tool-height following, lighting, audio and render quality.

Lower a bucket until its teeth reach the ground. Curl it in while retracting the stick, then raise and swing the load. Open the bucket to dump it. The Machine Yard offers three tool sizes and a tiltrotator that can be fitted between the arm and any attachment, including the forks.

The simulation uses a deformable heightfield, contact samples along the linkage, and separate track inputs. It models terrain and material movement at game scale.

## Run locally

Requires a current browser with WebGL 2 and Node.js 20 or later for the development server.

```sh
npm run dev
npm test
```

Open `http://localhost:3000`. The static game has no build step or runtime network dependencies. GitHub Pages deploys the static files through the included workflow.

Three.js and bundled fonts are distributed with their respective license files in `vendor/` and `assets/`.
