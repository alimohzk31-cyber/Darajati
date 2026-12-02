param([switch]$DebugOnly)
$ErrorActionPreference='Stop'
$project=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$signing=Join-Path $project 'private-signing\android'
$java='C:\Program Files\Eclipse Adoptium\jdk-21.0.12.101-hotspot'
if(-not (Test-Path -LiteralPath (Join-Path $java 'bin\java.exe'))){throw 'Java 21 is required. Update the local Java path in this script if necessary.'}
$previousJava=$env:JAVA_HOME
$previousEcho=$env:DEBUG
try {
    $env:JAVA_HOME=$java
    $env:DEBUG=$null
    if(-not $DebugOnly){
        if(-not (Test-Path -LiteralPath (Join-Path $signing 'darajati-release.p12'))){throw 'The original private signing key is required; never generate a replacement for updates.'}
        $env:DARAJATI_KEYSTORE='../private-signing/android/darajati-release.p12'
        $secure=(Get-Content -LiteralPath (Join-Path $signing 'password.dpapi') -Raw).Trim() | ConvertTo-SecureString
        $credential=[Management.Automation.PSCredential]::new('signing',$secure)
        $env:DARAJATI_STORE_PASSWORD=$credential.GetNetworkCredential().Password
    }
    Push-Location (Join-Path $project 'android')
    try {
        $tasks=if($DebugOnly){@('assembleDebug','lintDebug')}else{@('assembleRelease','bundleRelease','lintRelease')}
        # Relative classpath avoids Java's native Windows argument conversion for Arabic paths.
        $previousActionPreference=$ErrorActionPreference
        try {
            # Java warnings on stderr are not Gradle failures in Windows PowerShell.
            $ErrorActionPreference='Continue'
            & (Join-Path $java 'bin\java.exe') -classpath 'gradle/wrapper/gradle-wrapper.jar' org.gradle.wrapper.GradleWrapperMain -p . @tasks --console plain
            $gradleExitCode=$LASTEXITCODE
        } finally { $ErrorActionPreference=$previousActionPreference }
        if($gradleExitCode -ne 0){throw 'Android build failed. Signing credentials were not printed.'}
        if(-not $DebugOnly){
            $output=Join-Path $project 'release\android'
            New-Item -ItemType Directory -Path $output -Force | Out-Null
            Copy-Item -LiteralPath (Join-Path $project 'android\app\build\outputs\apk\release\app-release.apk') -Destination (Join-Path $output 'Darajati.apk')
            Copy-Item -LiteralPath (Join-Path $project 'android\app\build\outputs\bundle\release\app-release.aab') -Destination (Join-Path $output 'Darajati.aab')
            Get-FileHash -LiteralPath (Join-Path $output 'Darajati.apk'),(Join-Path $output 'Darajati.aab') -Algorithm SHA256 | Select-Object Path,Hash
        }
    } finally { Pop-Location }
} finally {
    $env:DARAJATI_STORE_PASSWORD=$null
    $env:DARAJATI_KEYSTORE=$null
    $env:JAVA_HOME=$previousJava
    $env:DEBUG=$previousEcho
}
