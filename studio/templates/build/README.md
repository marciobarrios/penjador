# Making a template

Only needed for a new cut, or to correct one. A cut has two templates, one for each technique. The working files go to
`.work/`, which is not in git, and `pack.py` turns them into the small pictures of `../data`.

Python needs `numpy scipy opencv-python-headless onnxruntime`. Blender is version 5.

## Photo

`sources/<cut>.jpg` is a photograph of a blank white shirt, made with an image model, so it belongs to nobody else.
`photo.py` cuts it out and works out which point of the artwork each pixel shows, from a few points marked by hand in
its table `T`.

```sh
python photo.py polo                                            # also .work/check-polo.png, to see the parts in colours
python pack.py photo polo .work/photo-polo.npz ../data/photo-polo
```

## 3D

`cloth.py` sews the pattern and lets it fall, and `bake.py` adds collar, laces or buttons and renders what each pixel
is (`uv`) and how lit it is (`shade`). The simulations are kept in `sources/`: `laces` uses `polo`, and `grandad` uses
`crew`.

```sh
blender -b --python cloth.py -- $PWD/sources/polo.blend 2 -.02 .8 polo 5 18       # bending, shrinking, pressure, cut, friction, last frame with pressure
blender -b --python bake.py -- $PWD/sources/polo.blend laces uv $PWD/.work/3d-laces-uv.png 1500 1 $PWD/sources/seams.png
blender -b --python bake.py -- $PWD/sources/polo.blend laces shade $PWD/.work/3d-laces-sh.png 1500 64 $PWD/sources/seams.png
python pack.py 3d laces .work/3d-laces ../data/3d-laces
```

The simulations in use: `crew` 2 -.02 .9, `v` 2 -.016 .7, `polo` 2 -.02 .8 and `long` 2 -.02 .6, all with 5 and 18 at the end.
