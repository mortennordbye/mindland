# Credits

## Models and textures

The raccoon model (`assets/raccoon.bin`) is made by Morten Victor Nordbye. It is not under the MIT licence of the code. You may use it when you run this project, but not in other projects: [assets/raccoon.LICENSE](assets/raccoon.LICENSE).

The icon (`assets/icon.svg`) is made for this project and has the MIT licence, like the code. The pictures in `docs/pictures/` are taken from the running program. The raccoon in them has the same terms as the model.

All other models and textures are made from scans of [Poly Haven](https://polyhaven.com), which are [CC0](https://polyhaven.com/license). They were made smaller for the web with `tools/build_garden.py`. They are in `assets/garden.bin` and `assets/garden/`.

| Used for | Source | Made by |
|---|---|---|
| trees (`life_*`) | [Island Tree 01](https://polyhaven.com/a/island_tree_01) | Rob Tuytel, Rico Cilliers |
| trees (`jac_*`) | [Jacaranda Tree](https://polyhaven.com/a/jacaranda_tree) | Rico Cilliers, Rob Tuytel |
| fern | [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers |
| flowers | [Flower Empodium](https://polyhaven.com/a/flower_empodium) | Jenelle van Heerden, Rico Cilliers |
| flowers | [Flower Gazania](https://polyhaven.com/a/flower_gazania) | James Ray Cock, Jenelle van Heerden |
| flowers | [Flower Ursinia](https://polyhaven.com/a/flower_ursinia) | Jenelle van Heerden, Rico Cilliers |
| flowers | [Periwinkle Plant](https://polyhaven.com/a/periwinkle_plant) | Amal Kumar |
| fruit | [Food Pomegranate 01](https://polyhaven.com/a/food_pomegranate_01) | Oliver Harries |
| rocks | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01), [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) | Kless Gyzen |
| walls and stone | [Grey Plaster](https://polyhaven.com/a/grey_plaster) | Rob Tuytel |
| wood | [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel |
| ground | [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni |
| bed of the streams | [River Small Rocks](https://polyhaven.com/a/river_small_rocks) | Rob Tuytel, Rico Cilliers |
| cloth (in the folder, not used now) | [Denim Fabric 04](https://polyhaven.com/a/denim_fabric_04) | colormass, Rico Cilliers |

The shape of the land, the animals, the house and all things that he makes are made by the code.

## Sounds

There are no sound files. `src/web/sound.ts` makes all sounds from noise and tones.

## Software

- [three.js](https://threejs.org), MIT, is part of the built page.
- [Anthropic SDK for TypeScript](https://github.com/anthropics/anthropic-sdk-typescript), Apache 2.0
- [Playwright](https://playwright.dev), Apache 2.0, and Chromium, which is part of the image. Its licences are in `/opt/chromium/LICENSE.headless_shell`.
- [tini](https://github.com/krallin/tini), MIT, and [DejaVu fonts](https://dejavu-fonts.github.io), in the image
