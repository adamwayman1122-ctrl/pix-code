# Puts an app window on the Windows desktop, behind the icons.
#   -Hwnd <handle> -X -Y -W -H : attach (physical screen pixels)
#   -Refresh                   : repaint the user's normal wallpaper after windows were removed
param([long]$Hwnd = 0, [int]$X, [int]$Y, [int]$W, [int]$H, [switch]$Refresh)
$ErrorActionPreference = 'Stop'
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Desk {
  delegate bool EnumProc(IntPtr h, IntPtr l);
  [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string c, string n);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindowEx(IntPtr p, IntPtr a, string c, string n);
  [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);
  [DllImport("user32.dll")] static extern IntPtr SendMessageTimeout(IntPtr h, uint m, IntPtr w, IntPtr l, uint f, uint t, out IntPtr r);
  [DllImport("user32.dll", SetLastError = true)] static extern IntPtr SetParent(IntPtr c, IntPtr p);
  [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr h, uint f);
  [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetLong(IntPtr h, int i);
  [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr SetLong(IntPtr h, int i, IntPtr v);
  [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h, uint k, byte a, uint f);
  [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h, IntPtr a, int x, int y, int w, int t, uint f);
  [DllImport("user32.dll")] static extern bool ScreenToClient(IntPtr h, ref POINT p);
  [DllImport("user32.dll")] static extern IntPtr SetThreadDpiAwarenessContext(IntPtr c);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern bool SystemParametersInfo(uint a, uint b, string v, uint f);

  public static void Refresh() { SystemParametersInfo(20, 0, null, 0); }

  public static string Attach(IntPtr win, int x, int y, int w, int h) {
    try { SetThreadDpiAwarenessContext(new IntPtr(-4)); } catch (EntryPointNotFoundException) { }
    IntPtr progman = FindWindow("Progman", null), r;
    if (progman == IntPtr.Zero) throw new Exception("desktop window not found");
    // Ask Explorer to create the layer that sits between the wallpaper and the icons.
    SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(0), 0, 1000, out r);
    SendMessageTimeout(progman, 0x052C, new IntPtr(0xD), new IntPtr(1), 0, 1000, out r);
    System.Threading.Thread.Sleep(200);

    IntPtr parent = IntPtr.Zero, after = IntPtr.Zero; string mode;
    IntPtr icons = FindWindowEx(progman, IntPtr.Zero, "SHELLDLL_DefView", null);
    IntPtr layer = FindWindowEx(progman, IntPtr.Zero, "WorkerW", null);
    if (icons != IntPtr.Zero && layer != IntPtr.Zero) {        // Windows 11 24H2 and later
      parent = progman; after = icons; mode = "progman";
    } else {                                                  // Windows 10 and earlier Windows 11
      EnumWindows((t, l) => {
        if (FindWindowEx(t, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero) {
          IntPtr n = FindWindowEx(IntPtr.Zero, t, "WorkerW", null);
          if (n != IntPtr.Zero) parent = n;
        }
        return true;
      }, IntPtr.Zero);
      mode = "workerw";
      if (parent == IntPtr.Zero) { parent = progman; after = icons; mode = "fallback"; }
    }

    long style = GetLong(win, -16).ToInt64(), ex = GetLong(win, -20).ToInt64();
    style = (style & ~0x80000000L & ~0x00CF0000L) | 0x40000000L;   // drop popup and frame, become a child
    SetLong(win, -16, new IntPtr(style));
    SetLong(win, -20, new IntPtr(ex | 0x00080000L | 0x08000000L)); // layered, never takes focus
    SetLayeredWindowAttributes(win, 0, 255, 2);
    SetParent(win, parent);
    if (GetAncestor(win, 1) != parent) throw new Exception("SetParent failed: " + Marshal.GetLastWin32Error());
    POINT p; p.X = x; p.Y = y; ScreenToClient(parent, ref p);
    SetWindowPos(win, after, p.X, p.Y, w, h, 0x0010 | 0x0020 | 0x0040);
    if (mode == "progman") SetWindowPos(layer, new IntPtr(1), 0, 0, 0, 0, 0x0013);
    return "attached:" + mode;
  }
}
'@
if ($Refresh) { [Desk]::Refresh() } else { [Desk]::Attach([IntPtr]$Hwnd, $X, $Y, $W, $H) }
