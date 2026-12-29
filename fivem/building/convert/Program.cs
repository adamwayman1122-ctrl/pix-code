// XML -> .ydr + .ytyp, then loads both files back and checks what is really inside them.
using System;
using System.IO;
using System.Linq;
using CodeWalker.GameFiles;
using SharpDX;

const string Name = "pix_falafel_shop";
var input = Path.GetFullPath(args[0]);
var output = Path.GetFullPath(args[1]);
Directory.CreateDirectory(output);

var ydr = XmlYdr.GetYdr(File.ReadAllText(Path.Combine(input, Name + ".ydr.xml")), input);
File.WriteAllBytes(Path.Combine(output, Name + ".ydr"), ydr.Save());

JenkIndex.Ensure(Name);
var d = ydr.Drawable;
var ytyp = new YtypFile();
ytyp._CMapTypes.name = JenkHash.GenHash("pix_falafel");
var a = ytyp.AddArchetype();
a._BaseArchetypeDef.name = a._BaseArchetypeDef.assetName = JenkHash.GenHash(Name);
a._BaseArchetypeDef.physicsDictionary = JenkHash.GenHash(Name); // collision is embedded in the drawable
a._BaseArchetypeDef.lodDist = 300;
a._BaseArchetypeDef.hdTextureDist = 100;
a._BaseArchetypeDef.flags = 32; // static
a._BaseArchetypeDef.bbMin = d.BoundingBoxMin;
a._BaseArchetypeDef.bbMax = d.BoundingBoxMax;
a._BaseArchetypeDef.bsCentre = d.BoundingCenter;
a._BaseArchetypeDef.bsRadius = d.BoundingSphereRadius;
File.WriteAllBytes(Path.Combine(output, "pix_falafel.ytyp"), ytyp.Save());

// ---- read back
void Check(bool ok, string what) { Console.WriteLine((ok ? "ok   " : "FAIL ") + what); if (!ok) Environment.ExitCode = 1; }
var bytes = File.ReadAllBytes(Path.Combine(output, Name + ".ydr"));
Check(BitConverter.ToUInt32(bytes, 0) == 0x37435352 && BitConverter.ToInt32(bytes, 4) == 165, "ydr is an RSC7 v165 resource");
var back = new YdrFile();
RpfFile.LoadResourceFile(back, bytes, 165);
var bd = back.Drawable;
var geoms = bd.DrawableModels.High[0].Geometries;
Check(geoms.Length == d.DrawableModels.High[0].Geometries.Length, $"{geoms.Length} geometries, {geoms.Sum(g => (int)g.IndicesCount) / 3} triangles");
Check(geoms.All(g => g.VerticesCount > 0 && g.IndexBuffer.Indices.All(i => i < g.VerticesCount)), "every index points at a vertex");
var tex = bd.ShaderGroup.TextureDictionary.Textures.data_items;
Check(tex.All(t => t.Width == 512 && t.Levels == 8 && t.Data?.FullData?.Length > 131072), $"{tex.Length} textures with mipmaps");
Check(bd.ShaderGroup.Shaders.data_items.All(s => s.ParametersList.Parameters[0].Data is TextureBase t && tex.Any(x => x.NameHash == t.NameHash)), "every material finds its texture");
var bounds = bd.Bound as BoundComposite;
Check(bounds?.Children?.data_items?.Length > 20, $"{bounds?.Children?.data_items?.Length} collision boxes, tree {(bounds?.BVH != null)}");

string Walk(float x0, float y0, float x1, float y1, float z)
{
    var dir = new Vector3(x1 - x0, y1 - y0, 0); var len = dir.Length(); dir.Normalize();
    var best = float.MaxValue;
    foreach (var c in bounds.Children.data_items)
    {
        // boxes are only moved, never rotated
        var o = new Vector3(x0, y0, z) - c.Transform.TranslationVector;
        var ray = new Ray(o, dir); var bb = new BoundingBox(c.BoxMin, c.BoxMax);
        if (ray.Intersects(ref bb, out float t) && t < best) best = t;
    }
    return best < len ? "blocked" : "free";
}
foreach (var z in new[] { 0.3f, 1.0f, 1.8f })
{
    Check(Walk(0, -14, 0, -1.2f, z) == "free", $"entrance to counter is clear at {z}m");
    Check(Walk(-4, -14, -4, -9, z) == "blocked", $"front window and wall are solid at {z}m");
    Check(Walk(-10, -2, 0, -2, z) == "blocked", $"side wall is solid at {z}m");
    Check(Walk(0, 8, 0, 4, z) == "blocked", $"back wall is solid at {z}m");
    Check(Walk(-5.6f, -2, -5.6f, 2.3f, z) == "free", $"staff passage is clear at {z}m");
}
Check(Walk(2, -2, 2, 2, 0.5f) == "blocked", "counter is solid");
var yt = new YtypFile();
RpfFile.LoadResourceFile(yt, File.ReadAllBytes(Path.Combine(output, "pix_falafel.ytyp")), 2);
Check(yt.AllArchetypes?.Length == 1 && yt.AllArchetypes[0].Hash == JenkHash.GenHash(Name) && yt.AllArchetypes[0]._BaseArchetypeDef.lodDist == 300, "ytyp holds the archetype");
