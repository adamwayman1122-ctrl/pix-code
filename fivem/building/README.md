# Falafel shop building

`build.py` generates the building (geometry, textures, collision) and `convert/` turns it into the `.ydr` and `.ytyp` in `pix_falafel/stream`, then reads both back and checks them.

```bash
git clone --depth 1 https://github.com/dexyfex/CodeWalker /path/to/CodeWalker   # needs .NET 8 SDK
pip install pillow
python3 build.py /tmp/shop
dotnet run --project convert -p:CodeWalkerDir=/path/to/CodeWalker -- /tmp/shop ../pix_falafel/stream
```

Keep the counter, benches and fryers in line with `Points` in `shared.lua` and the heights in `client/world.lua`.
