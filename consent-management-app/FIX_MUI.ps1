# PowerShell script to fix MUI version issues
Write-Host "=== Fixing MUI Version Issues ===" -ForegroundColor Cyan

# Step 1: Backup current package.json
Write-Host "`n[1/5] Backing up package.json..." -ForegroundColor Yellow
Copy-Item package.json package.json.backup

# Step 2: Uninstall problematic MUI v9
Write-Host "`n[2/5] Removing MUI v9..." -ForegroundColor Yellow
npm uninstall @mui/material @mui/icons-material

# Step 3: Install compatible MUI v5
Write-Host "`n[3/5] Installing MUI v5..." -ForegroundColor Yellow
npm install @mui/material@5.15.0 @mui/icons-material@5.15.0 @emotion/react@11.11.0 @emotion/styled@11.11.0

# Step 4: Fix date-fns
Write-Host "`n[4/5] Fixing date-fns..." -ForegroundColor Yellow
npm install date-fns@2.30.0

# Step 5: Fix React versions
Write-Host "`n[5/5] Fixing React versions..." -ForegroundColor Yellow
npm install react@18.2.0 react-dom@18.2.0 react-router-dom@6.20.0

Write-Host "`n=== Fix Complete! ===" -ForegroundColor Green
Write-Host "Now run: npm start" -ForegroundColor Cyan
