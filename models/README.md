# Background removal models

| File                          | Origin                                                                                                                                                     | Licence    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| `u2netp.onnx`                 | [U²-Net](https://github.com/xuebinqin/U-2-Net), as published by [rembg](https://github.com/danielgatis/rembg)                                              | Apache-2.0 |
| `isnet-general-use.int8.onnx` | [IS-Net (DIS)](https://github.com/xuebinqin/DIS), as published by rembg. Weights quantized to 8 bits here with `onnxruntime.quantization.quantize_dynamic` | Apache-2.0 |

`src/server/cutout.ts` runs both and keeps the brightest value of the two masks: each one misses parts that the other finds.
