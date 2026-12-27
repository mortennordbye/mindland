# Credits

## Models and textures

The raccoon model (`assets/raccoon.bin`) is made by Morten Victor Nordbye. It is not under the MIT licence of the code. You may use it when you run this project, but not in other projects: [assets/raccoon.LICENSE](assets/raccoon.LICENSE).

The icon (`assets/icon.svg`) is made for this project and has the MIT licence, like the code. The pictures in `docs/pictures/` are taken from the running program. The raccoon in them has the same terms as the model.

The leaves and needles of the oaks, spruces, pines and bushes (`assets/garden/twigs.webp`) are drawn for this project by `tools/build_twigs.py`, and the code makes the shapes of these plants (`src/web/species.ts`). They have the MIT licence, like the code.

All other models and textures are made from scans of [Poly Haven](https://polyhaven.com), which are [CC0](https://polyhaven.com/license). They were made smaller for the web with `tools/build_garden.py` and `tools/build_plants.py`. They are in `assets/garden.bin` and `assets/garden/`.

| Used for | Source | Made by |
|---|---|---|
| trees (`life_*`) | [Island Tree 01](https://polyhaven.com/a/island_tree_01) | Rob Tuytel, Rico Cilliers |
| bark of the oaks | [Jolcham Oak Bark 01](https://polyhaven.com/a/jolcham_oak_bark_01) | Charlotte Baglioni |
| bark of the spruces | [Knotted Pine Bark](https://polyhaven.com/a/knotted_pine_bark) | Dimitrios Savva |
| bark of the Scots pines | [Pine Bark](https://polyhaven.com/a/pine_bark) | Dimitrios Savva |
| ferns | [Fern 02](https://polyhaven.com/a/fern_02) | Rob Tuytel, Rico Cilliers |
| grasses of the woods | [Grass Medium 01](https://polyhaven.com/a/grass_medium_01) | Rob Tuytel, Rico Cilliers |
| grasses of the hills | [Grass Medium 02](https://polyhaven.com/a/grass_medium_02) | Rico Cilliers |
| herb of the woods | [Celandine 01](https://polyhaven.com/a/celandine_01) | Rob Tuytel, Rico Cilliers |
| flowers | [Flower Empodium](https://polyhaven.com/a/flower_empodium) | Jenelle van Heerden, Rico Cilliers |
| flowers | [Flower Gazania](https://polyhaven.com/a/flower_gazania) | James Ray Cock, Jenelle van Heerden |
| flowers | [Flower Ursinia](https://polyhaven.com/a/flower_ursinia) | Jenelle van Heerden, Rico Cilliers |
| flowers | [Periwinkle Plant](https://polyhaven.com/a/periwinkle_plant) | Amal Kumar |
| fruit | [Food Pomegranate 01](https://polyhaven.com/a/food_pomegranate_01) | Oliver Harries |
| rocks | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01), [Rock Moss Set 02](https://polyhaven.com/a/rock_moss_set_02) | Kless Gyzen |
| walls and stone | [Grey Plaster](https://polyhaven.com/a/grey_plaster) | Rob Tuytel |
| wood | [Rough Wood](https://polyhaven.com/a/rough_wood) | Rob Tuytel |
| ground | [Leafy Grass](https://polyhaven.com/a/leafy_grass) | Charlotte Baglioni |
| floor of the woods | [Forest Ground 01](https://polyhaven.com/a/forrest_ground_01) | Rob Tuytel |
| old leaves on it | [Forest Leaves 03](https://polyhaven.com/a/forest_leaves_03) | Rob Tuytel, Dimitrios Savva |
| bed of the streams | [River Small Rocks](https://polyhaven.com/a/river_small_rocks) | Rob Tuytel, Rico Cilliers |

The shape of the land, the animals, the house and all things that he makes are made by the code.

## Sounds

There are no sound files. `src/web/sound.ts` makes all sounds from noise and tones.

## Software

- [three.js](https://threejs.org), MIT, is part of the built page.
- [Anthropic SDK for TypeScript](https://github.com/anthropics/anthropic-sdk-typescript), Apache 2.0
- [Playwright](https://playwright.dev), Apache 2.0, and Chromium, which is part of the image. Its licences are in `/opt/chromium/LICENSE.headless_shell`.
- [tini](https://github.com/krallin/tini), MIT, and [DejaVu fonts](https://dejavu-fonts.github.io), in the image
