# Ferrum Files for Windows

[Download Ferrum Files 0.5.1](https://github.com/printroutz-prog/Ferrum-Files/releases/download/v0.5.1/Ferrum-Files-0.5.1.exe) · [Release history](https://github.com/printroutz-prog/Ferrum-Files/releases) · [PringleZ](https://printroutz-prog.github.io/PringleZ/)

Windows x64 pre-release. Requires Microsoft Edge WebView2. The standalone executable has no Windows Authenticode signature. Keep Windows protection enabled.

## Updating

For versions through 0.4.3, close Ferrum, download the new executable once and replace the old copy. Keep its name and location to preserve existing shortcuts. From 0.5.0, open the orange version button and choose **Update and restart** when a newer build appears. The folder must be writable. Finish transfers before updating. Unsaved editor documents prompt you to save, discard or cancel.

## What Ferrum accesses

- **Local files** — Browsing reads names, attributes and metadata. Previews, content searches and the editor read file contents. Whole-PC search indexes names on accessible local fixed drives in memory. File actions run with your Windows permissions.
- **Dragging out** — Ferrum shares the selected file or folder paths with Windows drop targets. The receiving app decides how it uses them. Ferrum offers a copy and leaves the originals and clipboard unchanged.
- **Local data** — Settings, folder metadata, session paths, recovery drafts and WebView2 data live under `%LOCALAPPDATA%\Ferrum Files`. Drafts can contain unsaved text. The transition uses one frame of Ferrum’s own window in memory.
- **Network** — Opening What’s new checks a small release file at raw.githubusercontent.com. Confirming an update fetches the release from GitHub and its download hosts. These requests do not send document contents or your local file list. Browsing a network or synced location, opening other applications or using WebView2 can involve other services.
- **Updates** — Ferrum verifies a signed release description with an embedded public key and checks the EXE size and SHA-256 before installing it. The update signature is separate from Windows code signing. There is no background installer or scheduled update task.
- **Removal** — Close the program and remove the portable EXE. Back up any recovery drafts before deleting local app data.

## Check this release

The expected SHA-256 of Ferrum Files 0.5.1 is

`5530e6d55d311fe54ec2dcc233215ea2d13574db864029bb247bdcb71acf98b7`

Run `Get-FileHash '.\Ferrum-Files-0.5.1.exe'` in PowerShell in the download folder. A match confirms the released bytes. It cannot prove the absence of malicious behaviour. These disclosures describe the developer’s implementation and are not an independent audit.

## Source and notices

This repository distributes releases, update information and third-party notices. The original code in 0.5.1 is privately maintained. GitHub’s automatically generated source archives for new release tags contain only the public release materials. [Earlier GPLv3 source through 0.4.3](https://github.com/printroutz-prog/Ferrum-Files/tree/v0.4.3) remains available under its original terms.

