; Windows installer for people who only want to make videos: it carries Node.js, the app, its packages,
; FFmpeg and the video renderer's Chrome, so nothing else needs installing and no admin rights are asked.
; Built by .github/workflows/windows-installer.yml from the folder it stages in ..\stage.

#define AppVersion GetEnv("APP_VERSION")
#if AppVersion == ""
  #define AppVersion "0.0.0"
#endif

[Setup]
AppId={{6C5E2D0B-3F47-4B8E-9A61-5D2F8C7E4A19}
AppName=Shortform Studio
AppVersion={#AppVersion}
AppPublisher=vidanamario
AppPublisherURL=https://github.com/vidanamario/shortform-video-studio
; A short folder in the user's own profile: no admin rights, and Remotion's helpers stay under Windows' 260-character path limit.
DefaultDirName={localappdata}\Programs\Shortform Studio
DisableDirPage=yes
DisableProgramGroupPage=yes
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
OutputDir=..\dist-installer
OutputBaseFilename=ShortformStudio-Setup
SetupIconFile=icon.ico
UninstallDisplayIcon={app}\icon.ico
Compression=lzma2/max
SolidCompression=yes
WizardStyle=modern

[Languages]
Name: "en"; MessagesFile: "compiler:Default.isl"
Name: "es"; MessagesFile: "compiler:Languages\Spanish.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}"

[InstallDelete]
; An update replaces the program files but keeps your videos (data folder) and keys (.env).
Type: filesandordirs; Name: "{app}\node_modules"
Type: filesandordirs; Name: "{app}\server"
Type: filesandordirs; Name: "{app}\remotion"
Type: filesandordirs; Name: "{app}\web"
Type: filesandordirs; Name: "{app}\data\.bundle"

[Files]
Source: "..\stage\*"; DestDir: "{app}"; Flags: recursesubdirs createallsubdirs ignoreversion
Source: "icon.ico"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{autoprograms}\Shortform Studio"; Filename: "{app}\Shortform Studio.cmd"; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"
Name: "{autodesktop}\Shortform Studio"; Filename: "{app}\Shortform Studio.cmd"; WorkingDir: "{app}"; IconFilename: "{app}\icon.ico"; Tasks: desktopicon

[Run]
Filename: "{app}\Shortform Studio.cmd"; Description: "{cm:LaunchProgram,Shortform Studio}"; Flags: postinstall nowait shellexec skipifsilent
