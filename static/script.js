// Global variables
let lastPredictionData = null;
let lastPayloadData = null;
let brandsAndModels = {};
let engineConfigs = [];
let vehicleIds = {};

// Global constants
const CURRENT_YEAR = 2025; 
const MIN_YEAR = 1900;

// Required fields for validation
const requiredFields = [
  'brand', 'model', 'year', 'engine_config', 
  'horsepower', 'weight_kg', 'zero_to_60_s', 
  'top_speed_mph', 'mileage'
];

// Initialize the page
document.addEventListener('DOMContentLoaded', function() {
  // Set up event listeners for all interactive elements
  setupEventListeners();
  
  // Check model loading status
  checkModelStatus();
  
  // Fix year input field attributes
  fixYearInputAttributes();
  
  // Fetch brands and models data
  fetchBrandsAndModels();
  
  // Set up input animations
  setupInputAnimations();
  
  // Modify the comparison section to show multiple averages
  enhanceComparisonSection();
});

function enhanceComparisonSection() {
  // Get the price comparison grid
  const comparisonGrid = document.querySelector('.comparison-grid');
  if (!comparisonGrid) return;
  
  // Create a new row for full average (all models)
  const fullAverageItem = document.createElement('div');
  fullAverageItem.className = 'comparison-item';
  fullAverageItem.innerHTML = `
    <div class="comparison-label">All Models Average</div>
    <div id="comparison-full-avg" class="comparison-value actual-price">--</div>
    <div id="full-model-count" class="model-info" style="display: none;"></div>
  `;
  
  // Append the new row to the comparison grid
  comparisonGrid.appendChild(fullAverageItem);
  
  // Adjust the CSS for the comparison grid
  comparisonGrid.style.gridTemplateColumns = 'repeat(auto-fit, minmax(150px, 1fr))';
}

function setupEventListeners() {
  // Year input
  const yearInput = document.getElementById('year');
  if (yearInput) {
    // Remove any existing event listeners
    yearInput.removeEventListener('input', validateYearInput);
    
    // Only validate on blur, not while typing
    yearInput.addEventListener('blur', function() {
      validateYearInput(this);
    });
    
    yearInput.addEventListener('change', function() {
      checkVehicleId();
    });
  }
  
  // Brand select
  const brandSelect = document.getElementById('brand');
  if (brandSelect) {
    brandSelect.addEventListener('change', updateModelOptions);
  }
  
  // Model select
  const modelSelect = document.getElementById('model');
  if (modelSelect) {
    modelSelect.addEventListener('change', checkVehicleId);
  }
  
  // Warranty toggle
  const hasWarrantySelect = document.getElementById('has_warranty');
  if (hasWarrantySelect) {
    hasWarrantySelect.addEventListener('change', toggleWarrantyYears);
  }
  
  // Damage toggle
  const damageSelect = document.getElementById('damage');
  if (damageSelect) {
    damageSelect.addEventListener('change', toggleDamageCost);
  }
  
  // Limited Edition toggle
  const limitedEditionSelect = document.getElementById('limited_edition');
  if (limitedEditionSelect) {
    limitedEditionSelect.addEventListener('change', function() {
      // Update comparison label when limited edition status changes
      updateComparisonLabel();
    });
  }
  
  // Calculate button
  const calculateBtn = document.getElementById('calculate-btn');
  if (calculateBtn) {
    calculateBtn.addEventListener('click', validateAndPredict);
  }
  
  // Clear button
  const clearBtn = document.getElementById('clear-btn');
  if (clearBtn) {
    clearBtn.addEventListener('click', clearForm);
  }
  
  // Toggle JSON button
  const toggleJsonBtn = document.getElementById('toggle-json-btn');
  if (toggleJsonBtn) {
    toggleJsonBtn.addEventListener('click', toggleJson);
  }
  
  // Download PDF button
  const downloadPdfBtn = document.getElementById('download-pdf-btn');
  if (downloadPdfBtn) {
    downloadPdfBtn.addEventListener('click', downloadProfessionalPDF);
  }
}

function fixYearInputAttributes() {
  // Get the year input field
  const yearInput = document.getElementById('year');
  if (!yearInput) return;
  
  // Ensure it's a number input type
  yearInput.type = 'number';
  
  // Update the min and max attributes
  yearInput.setAttribute('min', MIN_YEAR);
  yearInput.setAttribute('max', CURRENT_YEAR);
  
  // If HTML doesn't allow for direct attribute updating, also use JavaScript constraints
  yearInput.min = MIN_YEAR;
  yearInput.max = CURRENT_YEAR;
  
  // Make sure it's not disabled or readonly
  yearInput.disabled = false;
  yearInput.readOnly = false;
  
  // Remove any pattern attribute that might restrict input
  yearInput.removeAttribute('pattern');
  
  console.log(`Year input field fixed: range ${MIN_YEAR}-${CURRENT_YEAR}, enabled for typing`);
}

function checkModelStatus() {
  fetch('/health')
    .then(response => response.json())
    .then(data => {
      updateModelStatusIndicator(data.ok);
    })
    .catch(error => {
      console.error('Error checking model status:', error);
      updateModelStatusIndicator(false);
    });
}

function updateModelStatusIndicator(isLoaded) {
  const indicator = document.getElementById('model-status-indicator');
  if (!indicator) return;
  
  const statusDot = indicator.querySelector('.status-indicator');
  const statusText = indicator.querySelector('span');
  
  if (isLoaded) {
    indicator.className = 'model-status loaded';
    statusDot.className = 'status-indicator loaded';
    statusText.textContent = 'Model Loaded';
    
    // Auto-hide after 5 seconds
    setTimeout(() => {
      indicator.style.opacity = '0';
      setTimeout(() => {
        indicator.style.display = 'none';
      }, 500);
    }, 5000);
  } else {
    indicator.className = 'model-status not-loaded';
    statusDot.className = 'status-indicator not-loaded';
    statusText.textContent = 'Model Not Loaded';
  }
}

function fetchBrandsAndModels() {
  fetch('/api/brands-models')
    .then(response => response.json())
    .then(data => {
      brandsAndModels = data;
      populateBrands();
      populateEngines();
    })
    .catch(error => {
      console.error('Error fetching brands and models:', error);
      // Use fallback data
      brandsAndModels = {
        "Ferrari": ["488 Pista", "SF90 Stradale", "F8 Tributo", "Roma", "812 Superfast"],
        "Lamborghini": ["Aventador", "Huracan", "Urus", "Sian"],
        "McLaren": ["720S", "Artura", "765LT", "GT"],
        "Porsche": ["911 Turbo S", "Taycan", "718 Cayman GT4"],
        "Bugatti": ["Chiron", "Veyron", "Divo"],
        "Aston Martin": ["DBS Superleggera", "Vantage", "DB11"]
      };
      populateBrands();
      populateEngines();
    });
}

function populateBrands() {
  const brandSelect = document.getElementById('brand');
  if (!brandSelect) return;
  
  brandSelect.innerHTML = '<option value="">Select Brand</option>';
  
  if (typeof brandsAndModels === 'object' && Object.keys(brandsAndModels).length > 0) {
    Object.keys(brandsAndModels).sort().forEach(brand => {
      const option = document.createElement('option');
      option.value = brand;
      option.textContent = brand;
      brandSelect.appendChild(option);
    });
  }
}

function populateEngines() {
  const engineSelect = document.getElementById('engine_config');
  const engineInfo = document.getElementById('engine-info');
  if (!engineSelect) return;
  
  engineSelect.innerHTML = '<option value="">Select Engine</option>';
  
  // Default engine types
  const defaultEngines = ["V6", "V8", "V10", "V12", "W12", "W16", "Flat-4", "Flat-6", "Inline-4", "Inline-5", "Inline-6", "Electric", "Hybrid V6", "Hybrid V8"];
  
  defaultEngines.forEach(engine => {
    const option = document.createElement('option');
    option.value = engine;
    option.textContent = engine;
    engineSelect.appendChild(option);
  });
  
  if (engineInfo) {
    engineInfo.textContent = "Using default engine types";
  }
}

function updateModelOptions() {
  const brandSelect = document.getElementById('brand');
  const modelSelect = document.getElementById('model');
  const modelInfo = document.getElementById('model-info');
  if (!brandSelect || !modelSelect) return;
  
  const selectedBrand = brandSelect.value;
  const vehicleIdDisplay = document.getElementById('vehicle-id');
  
  if (vehicleIdDisplay) {
    vehicleIdDisplay.textContent = '';
    vehicleIdDisplay.style.display = 'none';
  }
  
  if (modelInfo) {
    modelInfo.style.display = 'none';
    modelInfo.textContent = '';
  }
  
  // Clear current options
  modelSelect.innerHTML = '';
  
  if (!selectedBrand) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'Select Brand First';
    modelSelect.appendChild(option);
    return;
  }
  
  // Add default option
  const defaultOption = document.createElement('option');
  defaultOption.value = '';
  defaultOption.textContent = 'Select Model';
  modelSelect.appendChild(defaultOption);
  
  // Add models for the selected brand
  const models = brandsAndModels[selectedBrand] || [];
  if (models && Array.isArray(models)) {
    models.sort().forEach(model => {
      const option = document.createElement('option');
      option.value = model;
      option.textContent = model;
      modelSelect.appendChild(option);
    });
    
    if (modelInfo && models.length > 0) {
      modelInfo.textContent = `${models.length} models available for ${selectedBrand}`;
      modelInfo.style.display = 'block';
    }
  }
  
  // Check for vehicle ID (after model is selected)
  checkVehicleId();
}

function checkVehicleId() {
  const brandSelect = document.getElementById('brand');
  const modelSelect = document.getElementById('model');
  const yearInput = document.getElementById('year');
  const vehicleIdDisplay = document.getElementById('vehicle-id');
  
  if (!brandSelect || !modelSelect || !yearInput || !vehicleIdDisplay) return;
  
  const brand = brandSelect.value;
  const model = modelSelect.value;
  const year = yearInput.value;
  
  if (brand && model) {
    // Try to look up the vehicle ID
    const key = `${brand}|${model}|${year}`;
    const vehicleId = vehicleIds[key];
    
    if (vehicleId) {
      vehicleIdDisplay.textContent = `Vehicle ID: ${vehicleId}`;
      vehicleIdDisplay.style.display = 'block';
    } else {
      vehicleIdDisplay.textContent = '';
      vehicleIdDisplay.style.display = 'none';
    }
  } else {
    vehicleIdDisplay.textContent = '';
    vehicleIdDisplay.style.display = 'none';
  }
}

function validateYearInput(yearInput) {
  if (!yearInput) return;
  
  const year = parseInt(yearInput.value);
  
  if (isNaN(year) || yearInput.value === '') {
    // If it's not a valid number or empty, don't force a value
    return;
  }
  
  if (year > CURRENT_YEAR) {
    yearInput.value = CURRENT_YEAR;
    
    // Show validation message
    const validationMessage = document.getElementById('validation-message');
    if (validationMessage) {
      validationMessage.style.display = 'block';
      validationMessage.textContent = `Year cannot be in the future. Maximum allowed: ${CURRENT_YEAR}`;
      
      // Auto-hide after 3 seconds
      setTimeout(() => {
        validationMessage.style.display = 'none';
      }, 3000);
    }
  } else if (year < MIN_YEAR) {
    yearInput.value = MIN_YEAR;
    
    // Show validation message
    const validationMessage = document.getElementById('validation-message');
    if (validationMessage) {
      validationMessage.style.display = 'block';
      validationMessage.textContent = `Year cannot be earlier than ${MIN_YEAR}`;
      
      // Auto-hide after 3 seconds
      setTimeout(() => {
        validationMessage.style.display = 'none';
      }, 3000);
    }
  }
}

function toggleWarrantyYears() {
  const hasWarrantySelect = document.getElementById('has_warranty');
  const warrantyYearsGroup = document.getElementById('warranty-years-group');
  
  if (!hasWarrantySelect || !warrantyYearsGroup) return;
  
  const hasWarranty = hasWarrantySelect.value === '1';
  
  if (hasWarranty) {
    warrantyYearsGroup.style.display = 'block';
  } else {
    warrantyYearsGroup.style.display = 'none';
  }
}

function toggleDamageCost() {
  const damageSelect = document.getElementById('damage');
  const damageCostGroup = document.getElementById('damage-cost-group');
  
  if (!damageSelect || !damageCostGroup) return;
  
  const hasDamage = damageSelect.value === '1';
  
  if (hasDamage) {
    damageCostGroup.style.display = 'block';
  } else {
    damageCostGroup.style.display = 'none';
  }
}

// Function to update the comparison label based on limited edition status
function updateComparisonLabel() {
  const limitedEditionSelect = document.getElementById('limited_edition');
  const isLimitedEdition = limitedEditionSelect && limitedEditionSelect.value === '1';
  
  const comparisonLabel = document.querySelector('.comparison-item:nth-child(2) .comparison-label');
  if (comparisonLabel) {
    comparisonLabel.textContent = isLimitedEdition ? 'Limited Edition Average' : 'Standard Models Average';
  }
}

function validateFields() {
  const validationMessage = document.getElementById('validation-message');
  if (!validationMessage) return false;
  
  let isValid = true;
  let missingFields = [];
  
  for (const fieldId of requiredFields) {
    const field = document.getElementById(fieldId);
    if (!field) continue;
    
    const value = field.value.trim();
    
    if (!value) {
      isValid = false;
      missingFields.push(fieldId);
      field.style.borderColor = 'var(--error)';
    } else {
      field.style.borderColor = 'var(--border)';
    }
  }
  
  // Check if year is valid (between MIN_YEAR and CURRENT_YEAR)
  const yearInput = document.getElementById('year');
  if (yearInput && yearInput.value) {
    const year = parseInt(yearInput.value);
    if (year > CURRENT_YEAR) {
      isValid = false;
      yearInput.style.borderColor = 'var(--error)';
      validationMessage.style.display = 'block';
      validationMessage.textContent = `Year cannot be in the future. Maximum allowed: ${CURRENT_YEAR}`;
      return isValid;
    } else if (year < MIN_YEAR) {
      isValid = false;
      yearInput.style.borderColor = 'var(--error)';
      validationMessage.style.display = 'block';
      validationMessage.textContent = `Year cannot be earlier than ${MIN_YEAR}`;
      return isValid;
    }
  }
  
  if (!isValid) {
    validationMessage.style.display = 'block';
    validationMessage.textContent = `Please fill in all required fields: ${missingFields.map(f => f.replace('_', ' ')).join(', ')}`;
  } else {
    validationMessage.style.display = 'none';
  }
  
  return isValid;
}

function validateAndPredict() {
  if (validateFields()) {
    predict();
  } else {
    // Scroll to validation message
    const validationMessage = document.getElementById('validation-message');
    if (validationMessage) {
      validationMessage.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }
}

function clearForm() {
  // Reset all form inputs
  document.querySelectorAll('input, select').forEach(input => {
    if (input.type === 'select-one') {
      input.selectedIndex = 0;
    } else if (input.type === 'number' || input.type === 'text' || input.type === 'date') {
      input.value = '';
    }
  });
  
  // Reset borders
  document.querySelectorAll('input, select').forEach(input => {
    input.style.borderColor = 'var(--border)';
  });
  
  // Hide validation message
  const validationMessage = document.getElementById('validation-message');
  if (validationMessage) {
    validationMessage.style.display = 'none';
  }
  
  // Hide vehicle ID
  const vehicleIdDisplay = document.getElementById('vehicle-id');
  if (vehicleIdDisplay) {
    vehicleIdDisplay.textContent = '';
    vehicleIdDisplay.style.display = 'none';
  }
  
  // Hide model info
  const modelInfo = document.getElementById('model-info');
  if (modelInfo) {
    modelInfo.textContent = '';
    modelInfo.style.display = 'none';
  }
  
  // Hide results section
  const resultSection = document.getElementById('result-section');
  if (resultSection) {
    resultSection.style.display = 'none';
  }
  
  // Clear stored data
  lastPredictionData = null;
  lastPayloadData = null;
  
  // Update dependent dropdowns
  updateModelOptions();
  toggleWarrantyYears();
  toggleDamageCost();
  
  // Update comparison label
  updateComparisonLabel();
}

async function predict() {
  const statusEl = document.querySelector('#status');
  const spinnerEl = document.querySelector('.spinner');
  const resultSection = document.querySelector('#result-section');
  
  if (!statusEl || !spinnerEl || !resultSection) {
    console.error("Required elements not found");
    return;
  }
  
  const statusSpan = statusEl.querySelector('span');
  if (statusSpan) {
    statusSpan.textContent = 'Calculating...';
  }
  
  spinnerEl.style.display = 'inline-block';
  resultSection.style.display = 'none';
  
  const hasWarrantySelect = document.getElementById('has_warranty');
  const hasWarranty = hasWarrantySelect && hasWarrantySelect.value === '1';
  
  const damageSelect = document.getElementById('damage');
  const hasDamage = damageSelect && damageSelect.value === '1';
  
  const limitedEditionSelect = document.getElementById('limited_edition');
  const isLimitedEdition = limitedEditionSelect && limitedEditionSelect.value === '1';
  
  const payload = {
    brand: getElementValue('brand'),
    model: getElementValue('model'),
    year: getElementValueAsInt('year'),
    engine_config: getElementValue('engine_config'),
    horsepower: getElementValueAsFloat('horsepower'),
    weight_kg: getElementValueAsFloat('weight_kg'),
    zero_to_60_s: getElementValueAsFloat('zero_to_60_s'),
    top_speed_mph: getElementValueAsFloat('top_speed_mph'),
    mileage: getElementValueAsFloat('mileage'),
    has_warranty: hasWarranty ? 1 : 0,
    warranty_years: hasWarranty ? getElementValueAsFloat('warranty_years') || 0 : 0,
    damage: hasDamage ? 1 : 0,
    damage_cost: hasDamage ? getElementValueAsFloat('damage_cost') || 0 : 0,
    color: getElementValue('color'),
    transmission: getElementValue('transmission'),
    previous_owners: getElementValueAsInt('previous_owners') || 0,
    limited_edition: isLimitedEdition ? 1 : 0,
    get_full_average: true  // Request full average data including both limited and standard models
  };
  
  // Store for PDF generation
  lastPayloadData = payload;

  try {
    const res = await fetch('/predict', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload)
    });

    let data;
    try { 
      const text = await res.text();
      data = JSON.parse(text); 
    } catch (e) { 
      console.error("Error parsing response:", e);
      data = { error: "Failed to parse response" }; 
    }

    if (!res.ok) {
      const outElement = document.getElementById('out');
      if (outElement) {
        outElement.textContent = JSON.stringify(data, null, 2);
      }
      
      if (statusSpan) {
        statusSpan.textContent = 'Error';
      }
      
      resultSection.style.display = 'block';
      spinnerEl.style.display = 'none';
      return;
    }
    
    // Store for PDF generation
    lastPredictionData = data;

    // Store raw JSON
    const outElement = document.getElementById('out');
    if (outElement) {
      outElement.textContent = JSON.stringify(data, null, 2);
    }
    
    // Update the UI with prediction results
    updatePredictionUI(data, payload);
    
    if (statusSpan) {
      statusSpan.textContent = '';
    }
    
    resultSection.style.display = 'block';
    spinnerEl.style.display = 'none';
    
    // Animate the factor bars
    setTimeout(() => {
      document.querySelectorAll('.factor-fill').forEach(el => {
        el.style.width = el.getAttribute('data-width') || '0%';
      });
    }, 300);
    
    // Scroll to result
    resultSection.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    
  } catch(e) {
    console.error("Prediction error:", e);
    
    const outElement = document.getElementById('out');
    if (outElement) {
      outElement.textContent = String(e);
    }
    
    if (statusSpan) {
      statusSpan.textContent = 'Network error';
    }
    
    resultSection.style.display = 'block';
    spinnerEl.style.display = 'none';
  }
}

function getElementValue(id) {
  const element = document.getElementById(id);
  return element ? element.value || undefined : undefined;
}

function getElementValueAsInt(id) {
  const element = document.getElementById(id);
  return element && element.value ? parseInt(element.value) || undefined : undefined;
}

function getElementValueAsFloat(id) {
  const element = document.getElementById(id);
  return element && element.value ? parseFloat(element.value) || undefined : undefined;
}

function updatePredictionUI(data, payload) {
  if (!data) return;
  
  // Get prediction value from response
  let predictedPrice = data.predicted_price || 0;
  
  // Determine if vehicle has damage
  const hasDamage = payload.damage === 1;
  
  // Subtract damage cost if damage exists
  if (hasDamage && payload.damage_cost > 0) {
    predictedPrice -= payload.damage_cost;
    // Ensure price doesn't go below zero
    predictedPrice = Math.max(0, predictedPrice);
  }
  
  // Format predicted price WITHOUT dollar sign (since we have the icon)
  const formattedPredictedPrice = (parseInt(predictedPrice) || 0).toLocaleString();
  
  const predictedPriceElement = document.getElementById('predicted-price');
  if (predictedPriceElement) {
    predictedPriceElement.textContent = formattedPredictedPrice;
  }
  
  // For comparison section, include dollar sign
  const comparisonPredictedElement = document.getElementById('comparison-predicted');
  if (comparisonPredictedElement) {
    comparisonPredictedElement.textContent = '$' + formattedPredictedPrice;
  }
  
  // Update car details
  updateElementText('car-brand-model', (payload.brand || 'Unknown') + ' ' + (payload.model || ''));
  updateElementText('car-year', payload.year || '');
  updateElementText('car-engine', payload.engine_config || 'Unknown');
  updateElementText('car-hp', payload.horsepower || '0');
  
  // Update condition
  updateElementText('car-damage', hasDamage ? 'Damaged' : 'No Damage');
  updateElementText('car-mileage', (payload.mileage || '0').toLocaleString());
  
  // Update warranty
  const hasWarranty = payload.has_warranty === 1;
  updateElementText('car-warranty', hasWarranty ? `${payload.warranty_years || '0'} years remaining` : 'No Warranty');
  
  // Update performance metrics
  updateElementText('metric-speed', payload.top_speed_mph || '0');
  updateElementText('metric-acceleration', payload.zero_to_60_s || '0');
  updateElementText('metric-weight', payload.weight_kg ? payload.weight_kg.toLocaleString() : '0');
  
  // Add new fields to the car details section if they exist in the DOM
  const detailsSection = document.querySelector('.car-details');
  if (detailsSection) {
    // Check if color detail exists, if not create it
    if (!document.getElementById('car-color') && payload.color) {
      const colorDetailGroup = document.createElement('div');
      colorDetailGroup.className = 'detail-group';
      colorDetailGroup.innerHTML = `
        <div class="detail-label">Color</div>
        <div class="detail-value"><span id="car-color" class="detail-highlight">${payload.color}</span></div>
      `;
      detailsSection.appendChild(colorDetailGroup);
    } else if (document.getElementById('car-color')) {
      updateElementText('car-color', payload.color || 'Unknown');
    }
    
    // Check if transmission detail exists, if not create it
    if (!document.getElementById('car-transmission') && payload.transmission) {
      const transmissionDetailGroup = document.createElement('div');
      transmissionDetailGroup.className = 'detail-group';
      transmissionDetailGroup.innerHTML = `
        <div class="detail-label">Transmission</div>
        <div class="detail-value"><span id="car-transmission">${payload.transmission}</span></div>
      `;
      detailsSection.appendChild(transmissionDetailGroup);
    } else if (document.getElementById('car-transmission')) {
      updateElementText('car-transmission', payload.transmission || 'Unknown');
    }
    
    // Check if previous owners detail exists, if not create it
    if (!document.getElementById('car-previous-owners') && payload.previous_owners !== undefined) {
      const ownersDetailGroup = document.createElement('div');
      ownersDetailGroup.className = 'detail-group';
      ownersDetailGroup.innerHTML = `
        <div class="detail-label">Previous Owners</div>
        <div class="detail-value"><span id="car-previous-owners">${payload.previous_owners}</span></div>
      `;
      detailsSection.appendChild(ownersDetailGroup);
    } else if (document.getElementById('car-previous-owners')) {
      updateElementText('car-previous-owners', payload.previous_owners || '0');
    }
    
    // Check if limited edition detail exists, if not create it
    if (!document.getElementById('car-limited-edition') && payload.limited_edition !== undefined) {
      const limitedEditionDetailGroup = document.createElement('div');
      limitedEditionDetailGroup.className = 'detail-group';
      limitedEditionDetailGroup.innerHTML = `
        <div class="detail-label">Limited Edition</div>
        <div class="detail-value"><span id="car-limited-edition" class="detail-highlight">${payload.limited_edition === 1 ? 'Yes' : 'No'}</span></div>
      `;
      detailsSection.appendChild(limitedEditionDetailGroup);
    } else if (document.getElementById('car-limited-edition')) {
      updateElementText('car-limited-edition', payload.limited_edition === 1 ? 'Yes' : 'No');
    }
  }
  
  // Handle actual price comparison if available
  const comparisonSection = document.getElementById('price-comparison');
  const actualPriceEl = document.getElementById('comparison-actual');
  const percentageDiffEl = document.getElementById('percentage-diff');
  const modelCountEl = document.getElementById('model-count');
  const fullAvgEl = document.getElementById('comparison-full-avg');
  const fullModelCountEl = document.getElementById('full-model-count');
  
  if (comparisonSection && actualPriceEl && percentageDiffEl) {
    // Update comparison label based on limited edition status
    const isLimitedEdition = payload.limited_edition === 1;
    const comparisonLabel = document.querySelector('.comparison-item:nth-child(2) .comparison-label');
    if (comparisonLabel) {
      comparisonLabel.textContent = isLimitedEdition ? 'Limited Edition Average' : 'Standard Models Average';
    }
    
    // Check for model average price (prioritize this)
    if (data.model_avg_price !== undefined) {
      const modelAvgPrice = data.model_avg_price;
      const modelAvgPercentageDiff = data.model_avg_percentage_difference || 0;
      const modelCount = data.model_count || 0;
      
      // Format model average price
      const formattedModelAvgPrice = '$' + (parseInt(modelAvgPrice) || 0).toLocaleString();
      actualPriceEl.textContent = formattedModelAvgPrice;
      
      // Show model count info with limited edition status
      if (modelCountEl && modelCount > 0) {
        modelCountEl.textContent = `Based on ${modelCount} ${isLimitedEdition ? 'limited edition' : 'standard'} ${payload.model} models`;
        modelCountEl.style.display = 'block';
      }
      
      // Format and color-code percentage difference
      const sign = modelAvgPercentageDiff >= 0 ? '+' : '';
      percentageDiffEl.textContent = `${sign}${modelAvgPercentageDiff.toFixed(2)}%`;
      
      // Remove all classes first
      percentageDiffEl.classList.remove('percentage-accurate', 'percentage-close', 'percentage-far');
      
      // Add appropriate class based on accuracy
      const absDiff = Math.abs(modelAvgPercentageDiff);
      if (absDiff < 5) {
        percentageDiffEl.classList.add('percentage-accurate');
      } else if (absDiff < 15) {
        percentageDiffEl.classList.add('percentage-close');
      } else {
        percentageDiffEl.classList.add('percentage-far');
      }
      
      comparisonSection.style.display = 'block';
      
      // Update full average if available
      if (data.full_avg_price !== undefined && fullAvgEl) {
        const fullAvgPrice = data.full_avg_price;
        const fullCount = data.full_count || 0;
        
        // Format full average price
        const formattedFullAvgPrice = '$' + (parseInt(fullAvgPrice) || 0).toLocaleString();
        fullAvgEl.textContent = formattedFullAvgPrice;
        
        // Show full model count info
        if (fullModelCountEl && fullCount > 0) {
          fullModelCountEl.textContent = `Based on ${fullCount} total ${payload.model} models`;
          fullModelCountEl.style.display = 'block';
        }
      } else if (data.model_avg_price !== undefined && fullAvgEl) {
        // If full average is not available but model average is, use that as a fallback
        const modelAvgPrice = data.model_avg_price;
        const modelCount = data.model_count || 0;
        
        // Format model average price as fallback
        const formattedModelAvgPrice = '$' + (parseInt(modelAvgPrice) || 0).toLocaleString();
        fullAvgEl.textContent = formattedModelAvgPrice;
        
        // Show count info with a note
        if (fullModelCountEl && modelCount > 0) {
          fullModelCountEl.textContent = `Same as ${isLimitedEdition ? 'limited edition' : 'standard'} average (${modelCount} models)`;
          fullModelCountEl.style.display = 'block';
        }
      }
    }
    // Fall back to exact match if no model average
    else if (data.actual_price !== undefined) {
      const actualPrice = data.actual_price;
      const percentageDiff = data.percentage_difference || 0;
      
      // Format actual price
      const formattedActualPrice = '$' + (parseInt(actualPrice) || 0).toLocaleString();
      actualPriceEl.textContent = formattedActualPrice;
      
      if (modelCountEl) {
        modelCountEl.style.display = 'none';
      }
      
      // Format and color-code percentage difference
      const sign = percentageDiff >= 0 ? '+' : '';
      percentageDiffEl.textContent = `${sign}${percentageDiff.toFixed(2)}%`;
      
      // Remove all classes first
      percentageDiffEl.classList.remove('percentage-accurate', 'percentage-close', 'percentage-far');
      
      // Add appropriate class based on accuracy
      const absDiff = Math.abs(percentageDiff);
      if (absDiff < 5) {
        percentageDiffEl.classList.add('percentage-accurate');
      } else if (absDiff < 15) {
        percentageDiffEl.classList.add('percentage-close');
      } else {
        percentageDiffEl.classList.add('percentage-far');
      }
      
      comparisonSection.style.display = 'block';
      
      // Also use actual price for full average as fallback
      if (fullAvgEl) {
        fullAvgEl.textContent = formattedActualPrice;
        if (fullModelCountEl) {
          fullModelCountEl.textContent = "Based on exact match";
          fullModelCountEl.style.display = 'block';
        }
      }
    } else {
      // If no actual price available
      actualPriceEl.innerHTML = '<span class="no-actual-price">Not available in database</span>';
      percentageDiffEl.innerHTML = '<span class="no-actual-price">N/A</span>';
      
      if (modelCountEl) {
        modelCountEl.style.display = 'none';
      }
      
      // Also set the full average to "Not available"
      if (fullAvgEl) {
        fullAvgEl.innerHTML = '<span class="no-actual-price">Not available in database</span>';
        if (fullModelCountEl) {
          fullModelCountEl.style.display = 'none';
        }
      }
      
      comparisonSection.style.display = 'block';
    }
  }
  
  // Set factor values based on the car specs
  // Performance factor (based on hp to weight ratio)
  const hpToWeight = payload.horsepower && payload.weight_kg ? 
    (payload.horsepower / payload.weight_kg) * 1000 : 0;
  
  let performanceImpact = 50; // default
  if (hpToWeight > 500) performanceImpact = 95;
  else if (hpToWeight > 400) performanceImpact = 85;
  else if (hpToWeight > 300) performanceImpact = 75;
  else if (hpToWeight > 200) performanceImpact = 65;
  
  setFactorWidth('factor-performance', performanceImpact);
  updateElementText('factor-performance-value', getImpactLabel(performanceImpact));
  
  // Brand factor (simplified example)
  const premiumBrands = ['ferrari', 'lamborghini', 'bugatti', 'mclaren', 'porsche', 'aston martin'];
  const highBrands = ['mercedes-benz', 'bmw', 'audi', 'bentley', 'rolls-royce'];
  
  let brandImpact = 50; // default
  const brand = (payload.brand || '').toLowerCase();
  
  if (premiumBrands.includes(brand)) brandImpact = 95;
  else if (highBrands.includes(brand)) brandImpact = 80;
  else if (brand) brandImpact = 65;
  
  setFactorWidth('factor-brand', brandImpact);
  updateElementText('factor-brand-value', getImpactLabel(brandImpact));
  
  // Condition factor (based on damage and mileage)
  let conditionImpact = 80; // default good condition
  
  if (hasDamage) {
    conditionImpact = 40; // damaged
  } else if (payload.mileage > 50000) {
    conditionImpact = 60; // high mileage
  } else if (payload.mileage < 10000) {
    conditionImpact = 90; // low mileage
  }
  
  setFactorWidth('factor-condition', conditionImpact);
  updateElementText('factor-condition-value', getConditionLabel(conditionImpact));
  
  // Mileage impact (higher mileage = higher impact = lower value)
  let mileageImpact = 25; // default low impact
  
  if (payload.mileage > 50000) mileageImpact = 90;
  else if (payload.mileage > 30000) mileageImpact = 70;
  else if (payload.mileage > 20000) mileageImpact = 50;
  else if (payload.mileage > 10000) mileageImpact = 30;
  
  setFactorWidth('factor-mileage', mileageImpact);
  updateElementText('factor-mileage-value', getImpactLabel(mileageImpact));
  
  // Add new limited edition factor if it's a limited edition
  const isLimitedEdition = payload.limited_edition === 1;
  if (isLimitedEdition) {
    const predictionFactors = document.querySelector('.prediction-factors');
    if (predictionFactors && !document.getElementById('factor-limited-edition')) {
      const limitedEditionFactor = document.createElement('div');
      limitedEditionFactor.className = 'factor';
      limitedEditionFactor.innerHTML = `
        <div class="factor-label">
          <span>Limited Edition</span>
          <span id="factor-limited-edition-value">Very High</span>
        </div>
        <div class="factor-bar">
          <div id="factor-limited-edition" class="factor-fill" data-width="95%"></div>
        </div>
      `;
      predictionFactors.appendChild(limitedEditionFactor);
      
      // Animate the factor bar
      setTimeout(() => {
        const factorFill = document.getElementById('factor-limited-edition');
        if (factorFill) {
          factorFill.style.width = '95%';
        }
      }, 300);
    } else if (document.getElementById('factor-limited-edition')) {
      setFactorWidth('factor-limited-edition', 95);
      updateElementText('factor-limited-edition-value', 'Very High');
    }
  }
}

function updateElementText(id, text) {
  const element = document.getElementById(id);
  if (element) {
    element.textContent = text;
  }
}

function setFactorWidth(id, percentage) {
  const element = document.getElementById(id);
  if (element) {
    element.setAttribute('data-width', `${percentage}%`);
  }
}

function getImpactLabel(value) {
  if (value >= 90) return 'Very High';
  if (value >= 75) return 'High';
  if (value >= 50) return 'Medium';
  if (value >= 25) return 'Low';
  return 'Very Low';
}

function getConditionLabel(value) {
  if (value >= 90) return 'Excellent';
  if (value >= 75) return 'Very Good';
  if (value >= 60) return 'Good';
  if (value >= 40) return 'Fair';
  return 'Poor';
}

function toggleJson() {
  const jsonData = document.getElementById('out');
  const toggleBtn = document.getElementById('toggle-json-btn');
  
  if (!jsonData || !toggleBtn) return;
  
  if (jsonData.style.display === 'block') {
    jsonData.style.display = 'none';
    toggleBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="16 18 22 12 16 6"></polyline>
        <polyline points="8 6 2 12 8 18"></polyline>
      </svg>
      Show JSON Data
    `;
  } else {
    jsonData.style.display = 'block';
    toggleBtn.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <polyline points="6 9 12 15 18 9"></polyline>
      </svg>
      Hide JSON Data
    `;
  }
}

function downloadProfessionalPDF() {
  // Check if library is available
  if (typeof window.jspdf === 'undefined') {
    alert('PDF generation library not loaded. Please try again later.');
    return;
  }
  
  if (!lastPredictionData || !lastPayloadData) {
    alert('No prediction results to download. Please make a prediction first.');
    return;
  }
  
  try {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');
    
    // Set colors
    const goldColor = [255, 215, 0];
    const darkBlue = [10, 11, 26];
    const grayText = [100, 100, 100];
    const blackText = [0, 0, 0];
    
    // Add header background
    doc.setFillColor(...darkBlue);
    doc.rect(0, 0, 210, 40, 'F');
    
    // Add title
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(...goldColor);
    doc.text('SUPERCAR VALUATION REPORT', 105, 20, null, null, 'center');
    
    // Add subtitle
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(255, 255, 255);
    const date = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    doc.text(`Generated on ${date}`, 105, 30, null, null, 'center');
    
    // Vehicle Details Section
    let yPos = 55;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...blackText);
    doc.text('VEHICLE SPECIFICATIONS', 20, yPos);
    
    // Add gold line under section title
    doc.setDrawColor(...goldColor);
    doc.setLineWidth(0.5);
    doc.line(20, yPos + 2, 60, yPos + 2);
    
    yPos += 10;
    
    // Vehicle details in two columns
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    
    const leftColumn = [
      { label: 'Brand', value: String(lastPayloadData.brand || 'N/A') },
      { label: 'Model', value: String(lastPayloadData.model || 'N/A') },
      { label: 'Year', value: String(lastPayloadData.year || 'N/A') },
      { label: 'Engine', value: String(lastPayloadData.engine_config || 'N/A') },
      { label: 'Horsepower', value: `${lastPayloadData.horsepower || 0} hp` }
    ];
    
    // Updated right column with new fields
    const rightColumn = [
      { label: 'Weight', value: `${(lastPayloadData.weight_kg || 0).toLocaleString()} kg` },
      { label: '0-60 mph', value: `${lastPayloadData.zero_to_60_s || 0} seconds` },
      { label: 'Color', value: `${lastPayloadData.color || 'Not specified'}` },
      { label: 'Transmission', value: `${lastPayloadData.transmission || 'Not specified'}` },
      { label: 'Limited Edition', value: lastPayloadData.limited_edition === 1 ? 'Yes' : 'No' }
    ];
    
    // Add bottom row for additional details
    const bottomRow = [
      { label: 'Mileage', value: `${(lastPayloadData.mileage || 0).toLocaleString()} miles` },
      { label: 'Previous Owners', value: `${lastPayloadData.previous_owners || 0}` },
      { label: 'Warranty', value: lastPayloadData.has_warranty ? `${lastPayloadData.warranty_years} years` : 'None' },
      { label: 'Damage', value: lastPayloadData.damage ? 'Yes' : 'No' }
    ];
    
    // Draw left column
    leftColumn.forEach((item, index) => {
      doc.setTextColor(...grayText);
      doc.text(item.label + ':', 20, yPos + (index * 7));
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(item.value, 50, yPos + (index * 7));
      doc.setFont('helvetica', 'normal');
    });
    
    // Draw right column
    rightColumn.forEach((item, index) => {
      doc.setTextColor(...grayText);
      doc.text(item.label + ':', 110, yPos + (index * 7));
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(item.value, 140, yPos + (index * 7));
      doc.setFont('helvetica', 'normal');
    });
    
    yPos += 40; // Add space for bottom row
    
    // Draw bottom row
    bottomRow.forEach((item, index) => {
      const xPos = 20 + (index * 45);
      doc.setTextColor(...grayText);
      doc.text(item.label + ':', xPos, yPos);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(item.value, xPos, yPos + 5);
      doc.setFont('helvetica', 'normal');
    });
    
    yPos += 15;
    
    // Valuation Section
    doc.setFillColor(...goldColor);
    doc.rect(0, yPos - 5, 210, 30, 'F');
    
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...darkBlue);
    doc.text('ESTIMATED MARKET VALUE', 105, yPos + 5, null, null, 'center');
    
    // Get the exact same price as shown in the UI
    let predictedPrice;
    const predictedPriceElement = document.getElementById('predicted-price');
    if (predictedPriceElement) {
      // Add dollar sign and use the exact text from the UI
      predictedPrice = '$' + predictedPriceElement.textContent;
    } else {
      // Fallback
      predictedPrice = '$' + (parseInt(lastPredictionData.predicted_price || 0)).toLocaleString();
    }
    
    doc.setFontSize(28);
    doc.text(predictedPrice, 105, yPos + 18, null, null, 'center');
    
    yPos += 35;
    
    // Accuracy Analysis (if model average price available)
    if (lastPredictionData.model_avg_price !== undefined) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(...blackText);
      doc.text('PRICE COMPARISON', 20, yPos);
      
      doc.setDrawColor(...goldColor);
      doc.setLineWidth(0.5);
      doc.line(20, yPos + 2, 60, yPos + 2);
      
      yPos += 10;
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      
      // Get values from UI if possible
      let modelAvgPrice, modelAvgPercentageDiff, fullAvgPrice;
      const comparisonActualElement = document.getElementById('comparison-actual');
      const percentageDiffElement = document.getElementById('percentage-diff');
      const fullAvgElement = document.getElementById('comparison-full-avg');
      
      if (comparisonActualElement) {
        modelAvgPrice = comparisonActualElement.textContent;
      } else {
        modelAvgPrice = '$' + (parseInt(lastPredictionData.model_avg_price || 0)).toLocaleString();
      }
      
      if (percentageDiffElement) {
        // Extract the numeric part
        const percentText = percentageDiffElement.textContent;
        const percentMatch = percentText.match(/[+-]?\d+(\.\d+)?/);
        modelAvgPercentageDiff = percentMatch ? parseFloat(percentMatch[0]) : 0;
      } else {
        modelAvgPercentageDiff = lastPredictionData.model_avg_percentage_difference || 0;
      }
      
      if (fullAvgElement) {
        fullAvgPrice = fullAvgElement.textContent;
      } else {
        fullAvgPrice = lastPredictionData.full_avg_price ? 
          '$' + (parseInt(lastPredictionData.full_avg_price)).toLocaleString() : 
          'N/A';
      }
      
      const modelCount = lastPredictionData.model_count || 0;
      const fullCount = lastPredictionData.full_count || 0;
      const isLimitedEditionForPDF = lastPayloadData.limited_edition === 1;
      
      const accuracy = Math.abs(modelAvgPercentageDiff) < 5 ? 'Excellent' : 
                      Math.abs(modelAvgPercentageDiff) < 15 ? 'Good' : 'Fair';
      
      doc.setTextColor(...grayText);
      doc.text('Predicted Price:', 20, yPos);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(predictedPrice, 60, yPos);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      // Update text to reflect limited edition status
      const avgPriceLabel = isLimitedEditionForPDF ? 'Limited Edition Average:' : 'Standard Models Average:';
      doc.text(avgPriceLabel, 20, yPos + 7);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(`${modelAvgPrice} (${modelCount} vehicles)`, 60, yPos + 7);
      
      // Add the full average price
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      doc.text('All Models Average:', 20, yPos + 14);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(`${fullAvgPrice} (${fullCount} total vehicles)`, 60, yPos + 14);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      doc.text('Difference:', 20, yPos + 21);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      const sign = modelAvgPercentageDiff >= 0 ? '+' : '';
      doc.text(`${sign}${modelAvgPercentageDiff.toFixed(2)}%`, 60, yPos + 21);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      doc.text('Accuracy Rating:', 20, yPos + 28);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(accuracy, 60, yPos + 28);
      
      yPos += 40;
    }
    // Fallback to exact match if available
    else if (lastPredictionData.actual_price !== undefined) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(...blackText);
      doc.text('PRICE COMPARISON', 20, yPos);
      
      doc.setDrawColor(...goldColor);
      doc.setLineWidth(0.5);
      doc.line(20, yPos + 2, 60, yPos + 2);
      
      yPos += 10;
      
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      
      const actualPrice = '$' + (parseInt(lastPredictionData.actual_price || 0)).toLocaleString();
      const percentageDiff = lastPredictionData.percentage_difference || 0;
      const accuracy = Math.abs(percentageDiff) < 5 ? 'Excellent' : 
                      Math.abs(percentageDiff) < 15 ? 'Good' : 'Fair';
      
      doc.setTextColor(...grayText);
      doc.text('Predicted Price:', 20, yPos);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(predictedPrice, 60, yPos);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      doc.text('Actual Market Price:', 20, yPos + 7);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(actualPrice, 60, yPos + 7);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      doc.text('Difference:', 20, yPos + 14);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      const sign = percentageDiff >= 0 ? '+' : '';
      doc.text(`${sign}${percentageDiff.toFixed(2)}%`, 60, yPos + 14);
      
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...grayText);
      doc.text('Accuracy Rating:', 20, yPos + 21);
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(accuracy, 60, yPos + 21);
      
      yPos += 35;
    }
    
    // Value Factors Section
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(...blackText);
    doc.text('VALUE IMPACT FACTORS', 20, yPos);
    
    doc.setDrawColor(...goldColor);
    doc.setLineWidth(0.5);
    doc.line(20, yPos + 2, 60, yPos + 2);
    
    yPos += 10;
    
    // Calculate factors (same as UI)
    const hpToWeight = lastPayloadData.horsepower && lastPayloadData.weight_kg ? 
      (lastPayloadData.horsepower / lastPayloadData.weight_kg) * 1000 : 0;
    
    let performanceScore = 50;
    if (hpToWeight > 500) performanceScore = 95;
    else if (hpToWeight > 400) performanceScore = 85;
    else if (hpToWeight > 300) performanceScore = 75;
    else if (hpToWeight > 200) performanceScore = 65;
    
    const hasDamageForPDF = lastPayloadData.damage === 1;
    const isLimitedEditionForPDF = lastPayloadData.limited_edition === 1;
    
    // Add limited edition factor
    const factors = [
      { name: 'Performance', score: performanceScore },
      { name: 'Brand Premium', score: 85 },
      { name: 'Condition', score: hasDamageForPDF ? 40 : 85 },
      { name: 'Mileage Impact', score: lastPayloadData.mileage > 30000 ? 30 : 80 }
    ];
    
    // Add limited edition factor if applicable
    if (isLimitedEditionForPDF) {
      factors.push({ name: 'Limited Edition', score: 95 });
    }
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    
    factors.forEach((factor, index) => {
      doc.setTextColor(...grayText);
      doc.text(factor.name, 20, yPos + (index * 8));
      
      // Draw bar
      const barWidth = 50;
      const barHeight = 4;
      const barX = 60;
      const barY = yPos + (index * 8) - 3;
      
      // Background bar
      doc.setFillColor(230, 230, 230);
      doc.rect(barX, barY, barWidth, barHeight, 'F');
      
      // Filled bar
      const fillWidth = (factor.score / 100) * barWidth;
      doc.setFillColor(...goldColor);
      doc.rect(barX, barY, fillWidth, barHeight, 'F');
      
      // Score text
      doc.setTextColor(...blackText);
      doc.setFont('helvetica', 'bold');
      doc.text(`${factor.score}%`, barX + barWidth + 5, yPos + (index * 8));
      doc.setFont('helvetica', 'normal');
    });
    
    // Footer
    doc.setFillColor(...darkBlue);
    doc.rect(0, 270, 210, 27, 'F');
    
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(255, 255, 255);
    doc.text('This valuation is based on machine learning analysis of market data.', 105, 280, null, null, 'center');
    doc.text('Actual market prices may vary based on location, condition, and market demand.', 105, 285, null, null, 'center');
    doc.text('© Supercar Price Predictor - Powered by Advanced Analytics', 105, 290, null, null, 'center');
    
    // Save the PDF
    const filename = `${lastPayloadData.brand}_${lastPayloadData.model}_Valuation_${new Date().toISOString().split('T')[0]}.pdf`;
    doc.save(filename);
    
  } catch (error) {
    console.error('PDF generation error:', error);
    alert('Error generating PDF. Please try again.');
  }
}

function setupInputAnimations() {
  const inputs = document.querySelectorAll('input, select');
  inputs.forEach(input => {
    input.addEventListener('focus', () => {
      if (input.parentElement) {
        input.parentElement.style.transform = 'translateY(-2px)';
        input.parentElement.style.transition = 'transform 0.2s ease';
      }
    });
    
    input.addEventListener('blur', () => {
      if (input.parentElement) {
        input.parentElement.style.transform = 'translateY(0)';
      }
    });
  });
// User-related functionality for the predictor
document.addEventListener('DOMContentLoaded', function() {
  // Check if auth module is available
  if (typeof window.auth === 'undefined') return;

  // Add save prediction button if user is logged in
  if (window.auth.isAuthenticated()) {
    addSavePredictionButton();
    addFavoriteButton();
  }
});

// Add save prediction button to the result card
function addSavePredictionButton() {
  const actionButtons = document.querySelector('.action-buttons');
  if (!actionButtons) return;
  
  // Create the save button
  const saveButton = document.createElement('button');
  saveButton.className = 'btn-save';
  saveButton.id = 'save-prediction-btn';
  saveButton.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path>
      <polyline points="17 21 17 13 7 13 7 21"></polyline>
      <polyline points="7 3 7 8 15 8"></polyline>
    </svg>
    Save Prediction
  `;
  
  // Add to the action buttons before toggle-json button
  const toggleJsonBtn = document.getElementById('toggle-json-btn');
  if (toggleJsonBtn) {
    actionButtons.insertBefore(saveButton, toggleJsonBtn);
  } else {
    actionButtons.appendChild(saveButton);
  }
  
  // Add event listener
  saveButton.addEventListener('click', savePrediction);
  
  // Add CSS for the new button
  const style = document.createElement('style');
  style.textContent = `
    .btn-save {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      border-radius: var(--radius);
      background-color: var(--success);
      color: white;
      border: none;
      font-size: 0.875rem;
      cursor: pointer;
      transition: background-color var(--transition);
    }
    
    .btn-save:hover {
      background-color: #0d946a;
    }
    
    .btn-save.saved {
      background-color: var(--text-secondary);
    }
    
    .btn-favorite {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      border-radius: var(--radius);
      background-color: var(--info);
      color: white;
      border: none;
      font-size: 0.875rem;
      cursor: pointer;
      transition: background-color var(--transition);
    }
    
    .btn-favorite:hover {
      background-color: #2563eb;
    }
    
    .btn-favorite.favorited {
      background-color: var(--warning);
    }
  `;
  document.head.appendChild(style);
}

// Add favorite button to the result card
function addFavoriteButton() {
  const actionButtons = document.querySelector('.action-buttons');
  if (!actionButtons) return;
  
  // Create the favorite button
  const favoriteButton = document.createElement('button');
  favoriteButton.className = 'btn-favorite';
  favoriteButton.id = 'favorite-btn';
  favoriteButton.innerHTML = `
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
    </svg>
    Add to Favorites
  `;
  
  // Add to the action buttons after save button
  const saveButton = document.getElementById('save-prediction-btn');
  if (saveButton) {
    actionButtons.insertBefore(favoriteButton, saveButton.nextSibling);
  } else {
    const toggleJsonBtn = document.getElementById('toggle-json-btn');
    if (toggleJsonBtn) {
      actionButtons.insertBefore(favoriteButton, toggleJsonBtn);
    } else {
      actionButtons.appendChild(favoriteButton);
    }
  }
  
  // Add event listener
  favoriteButton.addEventListener('click', addToFavorites);
}

// Save prediction to user's account
async function savePrediction() {
  // Check if prediction is available
  if (!lastPredictionData || !lastPayloadData) {
    alert('No prediction data available. Please make a prediction first.');
    return;
  }
  
  // Show loading state
  const saveButton = document.getElementById('save-prediction-btn');
  if (!saveButton) return;
  
  const originalButtonText = saveButton.innerHTML;
  saveButton.disabled = true;
  saveButton.innerHTML = `
    <div class="spinner"></div>
    Saving...
  `;
  
  try {
    // Prepare prediction data
    const predictionData = {
      vehicle_brand: lastPayloadData.brand,
      vehicle_model: lastPayloadData.model,
      vehicle_year: lastPayloadData.year,
      predicted_price: lastPredictionData.predicted_price,
      prediction_data: lastPayloadData
    };
    
    // Save prediction
    const response = await window.auth.authFetch('/users/predictions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(predictionData)
    });
    
    if (!response.ok) {
      throw new Error('Failed to save prediction');
    }
    
    // Update button
    saveButton.classList.add('saved');
    saveButton.disabled = false;
    saveButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20 6L9 17l-5-5"></path>
      </svg>
      Prediction Saved
    `;
    
    // Reset button after 3 seconds
    setTimeout(() => {
      saveButton.classList.remove('saved');
      saveButton.innerHTML = originalButtonText;
    }, 3000);
  } catch (error) {
    console.error('Error saving prediction:', error);
    
    // Reset button
    saveButton.disabled = false;
    saveButton.innerHTML = originalButtonText;
    
    // Show error message
    alert('Failed to save prediction. Please try again.');
  }
}

// Add vehicle to favorites
async function addToFavorites() {
  // Check if prediction is available
  if (!lastPayloadData || !lastPayloadData.brand || !lastPayloadData.model || !lastPayloadData.year) {
    alert('No vehicle data available. Please make a prediction first.');
    return;
  }
  
  // Show loading state
  const favoriteButton = document.getElementById('favorite-btn');
  if (!favoriteButton) return;
  
  const originalButtonText = favoriteButton.innerHTML;
  favoriteButton.disabled = true;
  favoriteButton.innerHTML = `
    <div class="spinner"></div>
    Adding...
  `;
  
  try {
    // Prepare favorite data
    const favoriteData = {
      vehicle_brand: lastPayloadData.brand,
      vehicle_model: lastPayloadData.model,
      vehicle_year: lastPayloadData.year
    };
    
    // Add to favorites
    const response = await window.auth.authFetch('/users/favorites', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(favoriteData)
    });
    
    if (!response.ok) {
      // Check if it's already a favorite
      const errorData = await response.json();
      if (errorData.detail === 'Vehicle already in favorites') {
        favoriteButton.classList.add('favorited');
        favoriteButton.disabled = false;
        favoriteButton.innerHTML = `
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
          </svg>
          Already in Favorites
        `;
        
        // Reset button after 3 seconds
        setTimeout(() => {
          favoriteButton.classList.remove('favorited');
          favoriteButton.innerHTML = originalButtonText;
        }, 3000);
        
        return;
      }
      
      throw new Error('Failed to add to favorites');
    }
    
    // Update button
    favoriteButton.classList.add('favorited');
    favoriteButton.disabled = false;
    favoriteButton.innerHTML = `
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"></path>
      </svg>
      Added to Favorites
    `;
    
    // Reset button after 3 seconds
    setTimeout(() => {
      favoriteButton.classList.remove('favorited');
      favoriteButton.innerHTML = originalButtonText;
    }, 3000);
  } catch (error) {
    console.error('Error adding to favorites:', error);
    
    // Reset button
    favoriteButton.disabled = false;
    favoriteButton.innerHTML = originalButtonText;
    
    // Show error message
    alert('Failed to add to favorites. Please try again.');
  }
}

// Pre-fill form from URL parameters (for when coming from favorites)
document.addEventListener('DOMContentLoaded', function() {
  // Get URL parameters
  const urlParams = new URLSearchParams(window.location.search);
  const brand = urlParams.get('brand');
  const model = urlParams.get('model');
  const year = urlParams.get('year');
  
  // Fill form fields if parameters exist
  if (brand) {
    const brandSelect = document.getElementById('brand');
    if (brandSelect) {
      brandSelect.value = brand;
      
      // Trigger change event to load models
      const event = new Event('change');
      brandSelect.dispatchEvent(event);
    }
  }
  
  if (model) {
    // Use setTimeout to wait for models to be loaded after brand selection
    setTimeout(() => {
      const modelSelect = document.getElementById('model');
      if (modelSelect) {
        modelSelect.value = model;
      }
    }, 500);
  }
  
  if (year) {
    const yearInput = document.getElementById('year');
    if (yearInput) {
      yearInput.value = year;
    }
  }
});

}