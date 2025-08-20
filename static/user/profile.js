/**
 * profile.js - Handles user profile functionality for Supercar Price Predictor
 */

document.addEventListener('DOMContentLoaded', function() {
  // First check if Auth is available
  if (!window.SupercarApp || !window.SupercarApp.Auth) {
    console.error('Auth module not found. Make sure app.js is loaded before profile.js');
    return;
  }
  
  // Create a local reference to Auth for convenience
  const Auth = window.SupercarApp.Auth;
  
  // Tab functionality
  setupTabs();
  
  // Profile form handling
  setupProfileForm(Auth);
  
  // Password form handling
  setupPasswordForm(Auth);
  
  // Saved predictions handling
  loadUserPredictions(Auth);
  
  // Favorites handling
  loadUserFavorites(Auth);
  
  // Profile image upload
  setupProfileImageUpload(Auth);
  
  // Modal handling
  setupModals(Auth);
});

// Set up tab switching functionality
function setupTabs() {
  const tabItems = document.querySelectorAll('.tab-item');
  const tabPanes = document.querySelectorAll('.tab-pane');
  
  if (!tabItems.length || !tabPanes.length) {
    console.warn('Tab elements not found');
    return;
  }
  
  tabItems.forEach(tab => {
    tab.addEventListener('click', function() {
      const targetTab = this.getAttribute('data-tab');
      
      // Update active tab
      tabItems.forEach(item => item.classList.remove('active'));
      this.classList.add('active');
      
      // Show target tab content
      tabPanes.forEach(pane => pane.classList.remove('active'));
      const targetPane = document.getElementById(`${targetTab}-tab`);
      if (targetPane) {
        targetPane.classList.add('active');
      }
      
      // Save active tab to sessionStorage
      sessionStorage.setItem('active_profile_tab', targetTab);
    });
  });
  
  // Restore active tab from sessionStorage
  const activeTab = sessionStorage.getItem('active_profile_tab');
  if (activeTab) {
    const tab = document.querySelector(`.tab-item[data-tab="${activeTab}"]`);
    if (tab) tab.click();
  }
}

// Set up profile form submission
function setupProfileForm(Auth) {
  const profileForm = document.getElementById('profile-form');
  const accountMessage = document.getElementById('account-message');
  
  if (!profileForm) {
    console.warn('Profile form not found');
    return;
  }
  
  profileForm.addEventListener('submit', async function(event) {
    event.preventDefault();
    
    try {
      // Get form data
      const formData = new FormData(profileForm);
      const userData = {
        username: formData.get('username'),
        email: formData.get('email'),
        first_name: formData.get('first_name'),
        last_name: formData.get('last_name')
      };
      
      // Check if token is available
      const token = Auth.getToken();
      if (!token) {
        showMessage(accountMessage, 'error', 'Not logged in. Please refresh the page and try again.');
        return;
      }
      
      // Submit update request
      const response = await fetch('/users/me', {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(userData)
      });
      
      if (response.ok) {
        showMessage(accountMessage, 'success', 'Profile updated successfully');
      } else {
        const data = await response.json();
        showMessage(accountMessage, 'error', data.detail || 'Failed to update profile');
      }
    } catch (error) {
      console.error('Profile update error:', error);
      showMessage(accountMessage, 'error', 'An error occurred while updating your profile');
    }
  });
}

// Set up password change form
function setupPasswordForm(Auth) {
  const passwordForm = document.getElementById('password-form');
  const passwordMessage = document.getElementById('password-message');
  
  if (!passwordForm) {
    console.warn('Password form not found');
    return;
  }
  
  passwordForm.addEventListener('submit', async function(event) {
    event.preventDefault();
    
    // Get form values
    const currentPassword = document.getElementById('current_password')?.value;
    const newPassword = document.getElementById('new_password')?.value;
    const confirmPassword = document.getElementById('confirm_password')?.value;
    
    // Basic validation
    if (!currentPassword || !newPassword || !confirmPassword) {
      showMessage(passwordMessage, 'error', 'Please fill in all fields');
      return;
    }
    
    if (newPassword !== confirmPassword) {
      showMessage(passwordMessage, 'error', 'New passwords do not match');
      return;
    }
    
    if (newPassword.length < 8) {
      showMessage(passwordMessage, 'error', 'Password must be at least 8 characters long');
      return;
    }
    
    try {
      // Check if token is available
      const token = Auth.getToken();
      if (!token) {
        showMessage(passwordMessage, 'error', 'Not logged in. Please refresh the page and try again.');
        return;
      }
      
      // Submit password change request
      const response = await fetch('/users/password', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword
        })
      });
      
      if (response.ok) {
        showMessage(passwordMessage, 'success', 'Password updated successfully');
        passwordForm.reset();
      } else {
        const data = await response.json();
        showMessage(passwordMessage, 'error', data.detail || 'Failed to update password');
      }
    } catch (error) {
      console.error('Password update error:', error);
      showMessage(passwordMessage, 'error', 'An error occurred while updating your password');
    }
  });
}

// Load user's saved predictions
async function loadUserPredictions(Auth) {
  const predictionsLoader = document.getElementById('predictions-loader');
  const predictionsEmpty = document.getElementById('predictions-empty');
  const predictionsList = document.getElementById('predictions-list');
  const predictionsMessage = document.getElementById('predictions-message');
  
  if (!predictionsList) {
    console.warn('Predictions list container not found');
    return;
  }
  
  try {
    if (predictionsLoader) predictionsLoader.style.display = 'flex';
    
    // Check if token is available
    const token = Auth.getToken();
    if (!token) {
      showMessage(predictionsMessage, 'error', 'Not logged in. Please refresh the page and try again.');
      if (predictionsLoader) predictionsLoader.style.display = 'none';
      return;
    }
    
    // Fetch user's predictions
    const response = await fetch('/users/predictions', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (!response.ok) {
      throw new Error(`Failed to load predictions: ${response.status}`);
    }
    
    const predictions = await response.json();
    
    if (predictionsLoader) predictionsLoader.style.display = 'none';
    
    if (!predictions || predictions.length === 0) {
      if (predictionsEmpty) predictionsEmpty.style.display = 'flex';
      return;
    }
    
    // Display predictions
    renderPredictions(predictions, predictionsList, Auth);
    
  } catch (error) {
    console.error('Error loading predictions:', error);
    if (predictionsLoader) predictionsLoader.style.display = 'none';
    showMessage(predictionsMessage, 'error', 'Failed to load predictions');
  }
}

// Render predictions list
function renderPredictions(predictions, container, Auth) {
  if (!container) return;
  
  // Clear container
  container.innerHTML = '';
  
  // Format currency
  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value);
  };
  
  // Sort predictions by date (newest first)
  predictions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  
  // Create prediction cards
  predictions.forEach(prediction => {
    const predictionDate = new Date(prediction.created_at).toLocaleDateString();
    
    const card = document.createElement('div');
    card.className = 'prediction-card';
    card.dataset.id = prediction.id;
    
    card.innerHTML = `
      <div class="prediction-header">
        <h3 class="prediction-title">${prediction.vehicle_brand || ''} ${prediction.vehicle_model || ''}</h3>
        <span class="prediction-date">${predictionDate}</span>
      </div>
      <div class="prediction-price">${formatCurrency(prediction.predicted_price || 0)}</div>
      <div class="prediction-specs">
        <div class="spec-item">
          <span class="spec-label">Year</span>
          <span class="spec-value">${prediction.vehicle_year || 'N/A'}</span>
        </div>
        ${prediction.prediction_data?.mileage ? `
          <div class="spec-item">
            <span class="spec-label">Mileage</span>
            <span class="spec-value">${Number(prediction.prediction_data.mileage).toLocaleString()}</span>
          </div>
        ` : ''}
        ${prediction.prediction_data?.horsepower ? `
          <div class="spec-item">
            <span class="spec-label">HP</span>
            <span class="spec-value">${prediction.prediction_data.horsepower}</span>
          </div>
        ` : ''}
      </div>
      <div class="prediction-actions">
        <button class="btn btn-small view-prediction" data-id="${prediction.id}">View Details</button>
        <button class="btn btn-small btn-danger delete-prediction" data-id="${prediction.id}">Delete</button>
      </div>
    `;
    
    container.appendChild(card);
    
    // Add event listeners
    card.querySelector('.view-prediction').addEventListener('click', function() {
      openPredictionModal(prediction, Auth);
    });
    
    card.querySelector('.delete-prediction').addEventListener('click', function() {
      deletePrediction(prediction.id, Auth);
    });
  });
}

// Load user's favorite vehicles
async function loadUserFavorites(Auth) {
  const favoritesLoader = document.getElementById('favorites-loader');
  const favoritesEmpty = document.getElementById('favorites-empty');
  const favoritesList = document.getElementById('favorites-list');
  const favoritesMessage = document.getElementById('favorites-message');
  
  if (!favoritesList) {
    console.warn('Favorites list container not found');
    return;
  }
  
  try {
    if (favoritesLoader) favoritesLoader.style.display = 'flex';
    
    // Check if token is available
    const token = Auth.getToken();
    if (!token) {
      if (favoritesLoader) favoritesLoader.style.display = 'none';
      if (favoritesEmpty) favoritesEmpty.style.display = 'flex';
      return;
    }
    
    // Fetch user's favorites
    const response = await fetch('/users/favorites', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (response.ok) {
      const favorites = await response.json();
      
      if (favoritesLoader) favoritesLoader.style.display = 'none';
      
      if (!favorites || favorites.length === 0) {
        if (favoritesEmpty) favoritesEmpty.style.display = 'flex';
        return;
      }
      
      // Display favorites
      renderFavorites(favorites, favoritesList, Auth);
    } else {
      // Handle API errors or show empty state
      if (favoritesLoader) favoritesLoader.style.display = 'none';
      if (favoritesEmpty) favoritesEmpty.style.display = 'flex';
    }
  } catch (error) {
    console.error('Error loading favorites:', error);
    if (favoritesLoader) favoritesLoader.style.display = 'none';
    
    // Show empty state for now (API endpoint might not exist yet)
    if (favoritesEmpty) favoritesEmpty.style.display = 'flex';
  }
}

// Render favorites list
function renderFavorites(favorites, container, Auth) {
  if (!container) return;
  
  // Clear container
  container.innerHTML = '';
  
  // Create favorite cards
  favorites.forEach(favorite => {
    const card = document.createElement('div');
    card.className = 'favorite-card';
    card.dataset.id = favorite.id;
    
    card.innerHTML = `
      <h3>${favorite.brand || ''} ${favorite.model || ''}</h3>
      <p>${favorite.year || ''}</p>
      <div class="favorite-actions">
        <button class="btn btn-small">View Details</button>
        <button class="btn btn-small btn-danger">Remove</button>
      </div>
    `;
    
    container.appendChild(card);
  });
}

// Setup profile image upload
function setupProfileImageUpload(Auth) {
  const profileUpload = document.getElementById('profile-upload');
  const profileImage = document.getElementById('profile-image');
  const accountMessage = document.getElementById('account-message');
  
  if (!profileUpload || !profileImage) {
    console.warn('Profile image elements not found');
    return;
  }
  
  profileUpload.addEventListener('change', async function(event) {
    const file = event.target.files[0];
    
    if (!file) return;
    
    // Check file type
    if (!file.type.startsWith('image/')) {
      showMessage(accountMessage, 'error', 'Please select an image file');
      return;
    }
    
    // Check file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      showMessage(accountMessage, 'error', 'File size exceeds 2MB limit');
      return;
    }
    
    try {
      // Create a FormData object
      const formData = new FormData();
      formData.append('profile_image', file);
      
      // Show preview immediately
      const reader = new FileReader();
      reader.onload = function(e) {
        profileImage.src = e.target.result;
      };
      reader.readAsDataURL(file);
      
      // Check if token is available
      const token = Auth.getToken();
      if (!token) {
        showMessage(accountMessage, 'error', 'Not logged in. Please refresh the page and try again.');
        return;
      }
      
      // Upload to server
      const response = await fetch('/users/profile-image', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`
        },
        body: formData
      });
      
      if (!response.ok) {
        throw new Error('Failed to upload image');
      }
      
      // Show success message
      showMessage(accountMessage, 'success', 'Profile image updated successfully');
      
    } catch (error) {
      console.error('Profile image upload error:', error);
      showMessage(accountMessage, 'error', 'Failed to upload profile image: ' + error.message);
    }
  });
}

// Set up modal functionality
function setupModals(Auth) {
  // Prediction details modal
  const modal = document.getElementById('prediction-modal');
  const modalClose = document.getElementById('modal-close');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const modalDownloadBtn = document.getElementById('modal-download-btn');
  
  if (!modal) {
    console.warn('Prediction modal not found');
    return;
  }
  
  // Close modal when clicking the X button
  if (modalClose) {
    modalClose.addEventListener('click', function() {
      modal.classList.remove('active');
    });
  }
  
  // Close modal when clicking the Close button
  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', function() {
      modal.classList.remove('active');
    });
  }
  
  // Download PDF button
  if (modalDownloadBtn) {
    modalDownloadBtn.addEventListener('click', function() {
      const predictionId = modal.dataset.predictionId;
      if (predictionId) {
        downloadPredictionPDF(predictionId, Auth);
      }
    });
  }
  
  // Close modal when clicking outside
  window.addEventListener('click', function(event) {
    if (event.target === modal) {
      modal.classList.remove('active');
    }
  });
}

// Open prediction details modal
function openPredictionModal(prediction, Auth) {
  const modal = document.getElementById('prediction-modal');
  const modalTitle = document.getElementById('modal-title');
  const modalBody = document.getElementById('modal-body');
  
  if (!modal || !modalTitle || !modalBody) {
    console.warn('Modal elements not found');
    return;
  }
  
  // Set modal title
  modalTitle.textContent = `${prediction.vehicle_brand || ''} ${prediction.vehicle_model || ''} (${prediction.vehicle_year || ''})`;
  
  // Set prediction ID for download button
  modal.dataset.predictionId = prediction.id;
  
  // Format currency
  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value);
  };
  
  // Format date
  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleString();
  };
  
  // Build modal content
  let content = `
    <div class="modal-prediction-details">
      <div class="modal-prediction-price">
        <h3>Estimated Value</h3>
        <div class="price-value">${formatCurrency(prediction.predicted_price || 0)}</div>
      </div>
      
      <div class="modal-prediction-info">
        <h3>Vehicle Information</h3>
        <div class="info-grid">
          <div class="info-row">
            <div class="info-label">Brand:</div>
            <div class="info-value">${prediction.vehicle_brand || 'N/A'}</div>
          </div>
          <div class="info-row">
            <div class="info-label">Model:</div>
            <div class="info-value">${prediction.vehicle_model || 'N/A'}</div>
          </div>
          <div class="info-row">
            <div class="info-label">Year:</div>
            <div class="info-value">${prediction.vehicle_year || 'N/A'}</div>
          </div>
  `;
  
  // Add additional specs from prediction data
  if (prediction.prediction_data) {
    const data = prediction.prediction_data;
    
    if (data.mileage) {
      content += `
        <div class="info-row">
          <div class="info-label">Mileage:</div>
          <div class="info-value">${parseInt(data.mileage).toLocaleString()} miles</div>
        </div>
      `;
    }
    
    if (data.horsepower) {
      content += `
        <div class="info-row">
          <div class="info-label">Horsepower:</div>
          <div class="info-value">${data.horsepower} hp</div>
        </div>
      `;
    }
    
    if (data.engine_config) {
      content += `
        <div class="info-row">
          <div class="info-label">Engine:</div>
          <div class="info-value">${data.engine_config}</div>
        </div>
      `;
    }
    
    if (data.transmission) {
      content += `
        <div class="info-row">
          <div class="info-label">Transmission:</div>
          <div class="info-value">${data.transmission}</div>
        </div>
      `;
    }
    
    if (data.drivetrain) {
      content += `
        <div class="info-row">
          <div class="info-label">Drivetrain:</div>
          <div class="info-value">${data.drivetrain}</div>
        </div>
      `;
    }
    
    if (data.color) {
      content += `
        <div class="info-row">
          <div class="info-label">Color:</div>
          <div class="info-value">${data.color}</div>
        </div>
      `;
    }
    
    if (data.interior_material) {
      content += `
        <div class="info-row">
          <div class="info-label">Interior:</div>
          <div class="info-value">${data.interior_material}</div>
        </div>
      `;
    }
    
    if (data.limited_edition !== undefined) {
      content += `
        <div class="info-row">
          <div class="info-label">Limited Edition:</div>
          <div class="info-value">${data.limited_edition === '1' || data.limited_edition === 1 ? 'Yes' : 'No'}</div>
        </div>
      `;
    }
  }
  
  content += `
      </div>
    </div>
    
    <div class="modal-prediction-timestamp">
      <p>Prediction made on: ${formatDate(prediction.created_at)}</p>
    </div>
  `;
  
  // Set modal content
  modalBody.innerHTML = content;
  
  // Show modal
  modal.classList.add('active');
}

// Delete prediction
async function deletePrediction(predictionId, Auth) {
  if (!confirm('Are you sure you want to delete this prediction?')) {
    return;
  }
  
  try {
    // Check if token is available
    const token = Auth.getToken();
    if (!token) {
      alert('Not logged in. Please refresh the page and try again.');
      return;
    }
    
    const response = await fetch(`/users/predictions/${predictionId}`, {
      method: 'DELETE',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    
    if (response.ok) {
      // Remove prediction card from UI
      const card = document.querySelector(`.prediction-card[data-id="${predictionId}"]`);
      if (card) {
        card.remove();
      }
      
      // Check if there are any predictions left
      const predictionsList = document.getElementById('predictions-list');
      const predictionsEmpty = document.getElementById('predictions-empty');
      
      if (predictionsList && predictionsList.children.length === 0) {
        if (predictionsEmpty) predictionsEmpty.style.display = 'flex';
      }
      
      // Show success message
      const predictionsMessage = document.getElementById('predictions-message');
      showMessage(predictionsMessage, 'success', 'Prediction deleted successfully');
    } else {
      throw new Error('Failed to delete prediction');
    }
  } catch (error) {
    console.error('Error deleting prediction:', error);
    const predictionsMessage = document.getElementById('predictions-message');
    showMessage(predictionsMessage, 'error', 'Failed to delete prediction');
  }
}

// Download prediction as PDF
function downloadPredictionPDF(predictionId, Auth) {
  alert('PDF download functionality will be implemented in a future update');
}

// Helper to show messages
function showMessage(element, type, text) {
  if (!element) {
    console.warn('Message element not found');
    return;
  }
  
  element.textContent = text;
  element.className = `profile-message ${type}`;
  element.style.display = 'block';
  
  // Auto-hide success messages after 5 seconds
  if (type === 'success') {
    setTimeout(() => {
      element.style.display = 'none';
    }, 5000);
  }
}