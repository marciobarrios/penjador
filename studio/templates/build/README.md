# Making a template

Only needed for a new cut, or to correct one. A cut has two templates, one for each technique. The working files go to
`.work/`, which is not in git, and `pack.py` turns them into the small pictures of `../data`.

Python needs `numpy scipy opencv-python-headless onnxruntime`. Blender is version 5.

## Photo

The photographed shirts are longer than the artwork, so what is below y = 480 comes out taller: 1.36 times in `v`, 1.21 in
`crew` and `mock`, 1.11 in `polo` and 1.26 in `grandad`. Where it shows, a spec draws the pattern of each picture apart, with a layer
of type `only`; the patterns ending in `-photo` are squeezed by that much.

`sources/<cut>.jpg` is a photograph of a blank white shirt, made with an image model, so it belongs to nobody else.
`photo.py` cuts it out and works out which point of the artwork each pixel shows, from a few points marked by hand in
its table `T`.

```sh
python photo.py polo                                            # also .work/check-polo.png, to see the parts in colours
python pack.py photo polo .work/photo-polo.npz ../data/photo-polo
```

`tidy.py` takes the small steps out of the outline, once, after `pack.py`:

```sh
python tidy.py ../data/photo-polo ../data/photo-v ../data/photo-grandad
```

`placket.py` takes the short placket out of the light of the long-sleeved polo, once, after `pack.py`:

```sh
python placket.py ../data/photo-long
```

`closed.py` then makes the light of the polos with the neck buttoned up, also for 3D: run it again after `pack.py`.

```sh
python closed.py ../data/photo-polo ../data/3d-polo
```

The tools also know `laces`, a collar tied with a cord. No shirt used it, and its photo had gathered sleeves, so it is not in
`../data`: photograph it with open sleeves before bringing it back.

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

The faces of the mesh leave a wavy seam between body and sleeve, artwork that does not meet at it, lines that shiver and
a broken strip of the back below the hem. `seams.py` puts that right, once, after `pack.py`:

```sh
python seams.py ../data/3d-laces
```

The collar comes out of Blender with one end lying over the other and with thin gaps around it, and the left sleeve
gathered at the end. `mitre.py` puts that right, cut by cut: the gaps are closed and both sides get the same sleeve; `v`
gets a clean point and no dark band around it, `crew` the front of the collar of `grandad`, `grandad` a plain, shorter and flat
placket, `long` a clean point and ribbed cuffs, and the polos a level back of the collar. Run it once, after `seams.py` has been run on all of
them, and with `crew` before `grandad`:

```sh
python mitre.py ../data/3d-v ../data/3d-crew ../data/3d-grandad ../data/3d-long ../data/3d-polo
```

`calm.py` evens out the lines along the edge of the sleeves, which came out ragged where the cloth turns away. Run it
once, after `mitre.py`, on the cuts that need it:

```sh
python calm.py ../data/3d-v ../data/3d-crew ../data/3d-grandad
```

`loosen.py` makes from each cut with short sleeves another template whose sleeves end wide open, for the specs with
`looseSleeves`. Run it last, also after `closed.py` and `mock.py`, when one of these templates changes:

```sh
for cut in v crew grandad polo mock; do python loosen.py ../data/3d-$cut ../data/3d-$cut-loose; done
```

The simulations in use: `crew` 2 -.02 .9, `v` 2 -.016 .7, `polo` 2 -.02 .8 and `long` 2 -.02 .6, all with 5 and 18 at the end.

## The high round neck

`mock` is `crew` with a collar that stands up, in both techniques. `mock.py` draws only the neck, from the measures in its
table `NECKS`, and needs no other source. Run it again when `crew` changes:

```sh
python mock.py ../data/photo-crew ../data/photo-mock
python mock.py ../data/3d-crew ../data/3d-mock
```
