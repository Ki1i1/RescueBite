@echo off
setlocal
pushd "%~dp0flutter_student"
if errorlevel 1 exit /b 1
where flutter >nul 2>&1
if errorlevel 1 (
  echo Flutter tidak ditemukan. Tambahkan folder bin Flutter ke PATH.
  popd
  exit /b 1
)
call flutter pub get
if errorlevel 1 goto done
call flutter run %*
:done
set "rbExit=%ERRORLEVEL%"
popd
exit /b %rbExit%
