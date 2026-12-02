"""Panel art for Inkfork: a small Stable Diffusion 1.5 LCM checkpoint on a T4.

Deploy:  modal deploy modal/image_gen.py
The model is ~1B parameters and runs 12 denoising steps by default, so one
panel takes a few seconds on a warm container. The container scales to zero when idle.
"""

import io
import os

import modal

MODEL_ID = os.environ.get("INKFORK_IMAGE_MODEL", "Lykon/dreamshaper-8-lcm")
CACHE_DIR = "/cache"

image = (
    modal.Image.debian_slim(python_version="3.12")
    .pip_install(
        "torch",
        "diffusers",
        "transformers",
        "accelerate",
        "safetensors",
        "fastapi[standard]",
    )
    .env({"HF_HOME": f"{CACHE_DIR}/hf", "INKFORK_IMAGE_MODEL": MODEL_ID})
)

app = modal.App("inkfork-image")
cache = modal.Volume.from_name("inkfork-cache", create_if_missing=True)

NEGATIVE = (
    "text, speech bubble, watermark, signature, logo, blurry, lowres, "
    "extra fingers, deformed hands, extra limbs, cropped face, frame, border"
)


@app.cls(
    image=image,
    gpu="T4",
    volumes={CACHE_DIR: cache},
    secrets=[modal.Secret.from_name("inkfork-auth")],
    scaledown_window=60,
    timeout=600,
)
class Panels:
    @modal.enter()
    def load(self):
        import torch
        from diffusers import AutoPipelineForText2Image, LCMScheduler

        model_id = os.environ["INKFORK_IMAGE_MODEL"]
        try:
            pipe = AutoPipelineForText2Image.from_pretrained(
                model_id, torch_dtype=torch.float16, variant="fp16"
            )
        except Exception:
            pipe = AutoPipelineForText2Image.from_pretrained(
                model_id, torch_dtype=torch.float16
            )
        pipe.scheduler = LCMScheduler.from_config(pipe.scheduler.config)
        pipe.safety_checker = None
        self.pipe = pipe.to("cuda")
        cache.commit()

    @modal.fastapi_endpoint(method="POST")
    def generate(self, body: dict):
        import torch
        from fastapi import HTTPException, Response

        # The shared token travels in the JSON body.
        if body.get("token") != os.environ["INKFORK_TOKEN"]:
            raise HTTPException(status_code=401, detail="bad token")

        prompt = str(body.get("prompt", ""))[:900]
        if not prompt:
            raise HTTPException(status_code=400, detail="prompt is required")
        width = min(int(body.get("width", 768)), 896) // 8 * 8
        height = min(int(body.get("height", 512)), 896) // 8 * 8
        seed = int(body.get("seed", 0))

        result = self.pipe(
            prompt=prompt,
            negative_prompt=NEGATIVE,
            width=width,
            height=height,
            num_inference_steps=int(body.get("steps", 12)),
            guidance_scale=float(body.get("guidance", 1.5)),
            generator=torch.Generator("cuda").manual_seed(seed),
        )
        buf = io.BytesIO()
        result.images[0].save(buf, format="PNG")
        return Response(content=buf.getvalue(), media_type="image/png")
