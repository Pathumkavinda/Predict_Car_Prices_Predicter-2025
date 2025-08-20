// static/user/home.js

document.addEventListener('DOMContentLoaded', function() {
  // Initialize brands slider
  initBrandsSlider();
  
  // Initialize testimonials
  initTestimonials();
});

// Initialize brands slider animation
function initBrandsSlider() {
  const brandsSlider = document.querySelector('.brands-slider');
  if (!brandsSlider) return;
  
  // Clone brand logos for infinite scroll effect
  const brandLogos = brandsSlider.querySelectorAll('.brand-logo');
  
  // Only proceed if we have brand logos
  if (brandLogos.length === 0) return;
  
  // Clone each logo and append to the slider
  brandLogos.forEach(logo => {
    const clone = logo.cloneNode(true);
    brandsSlider.appendChild(clone);
  });
  
  // Add animation class after cloning
  brandsSlider.classList.add('animate');
  
  // Pause animation on hover
  brandsSlider.addEventListener('mouseenter', function() {
    brandsSlider.style.animationPlayState = 'paused';
  });
  
  brandsSlider.addEventListener('mouseleave', function() {
    brandsSlider.style.animationPlayState = 'running';
  });
  
  // Add CSS animation dynamically
  const style = document.createElement('style');
  style.textContent = `
    .brands-slider.animate {
      display: flex;
      flex-wrap: nowrap;
      animation: slide 30s linear infinite;
      width: fit-content;
    }
    
    @keyframes slide {
      0% {
        transform: translateX(0);
      }
      100% {
        transform: translateX(-50%);
      }
    }
  `;
  document.head.appendChild(style);
}

// Initialize testimonials carousel
function initTestimonials() {
  const testimonials = document.querySelectorAll('.testimonial');
  if (testimonials.length <= 1) return;
  
  let currentIndex = 0;
  const testimonialInterval = 5000; // 5 seconds
  
  // Hide all testimonials except the first one
  testimonials.forEach((testimonial, index) => {
    if (index !== 0) {
      testimonial.style.display = 'none';
    }
  });
  
  // Function to show next testimonial
  function showNextTestimonial() {
    testimonials[currentIndex].style.display = 'none';
    currentIndex = (currentIndex + 1) % testimonials.length;
    testimonials[currentIndex].style.display = 'block';
    testimonials[currentIndex].style.opacity = '0';
    
    // Fade in
    setTimeout(() => {
      testimonials[currentIndex].style.transition = 'opacity 0.5s ease';
      testimonials[currentIndex].style.opacity = '1';
    }, 50);
  }
  
  // Start the carousel
  setInterval(showNextTestimonial, testimonialInterval);
}

// Check for authentication status
if (window.auth && window.auth.isAuthenticated()) {
  // User is logged in, add personalized content
  addPersonalizedContent();
}

// Add personalized content for logged-in users
function addPersonalizedContent() {
  const user = window.auth.getCurrentUser();
  if (!user) return;
  
  // Update CTA section
  const ctaContent = document.querySelector('.cta-content');
  if (ctaContent) {
    const heading = ctaContent.querySelector('h2');
    if (heading) {
      heading.textContent = `Welcome Back, ${user.first_name || user.username}!`;
    }
    
    const paragraph = ctaContent.querySelector('p');
    if (paragraph) {
      paragraph.textContent = 'Continue valuing your supercars with our prediction tool.';
    }
    
    const button = ctaContent.querySelector('.btn-primary');
    if (button) {
      button.textContent = 'Continue to Predictor';
    }
  }
  
  // Add recent predictions section if user has predictions
  fetchUserPredictions();
}

// Fetch user's recent predictions
async function fetchUserPredictions() {
  try {
    const response = await window.auth.authFetch('/users/predictions');
    
    if (!response.ok) {
      throw new Error('Failed to fetch predictions');
    }
    
    const predictions = await response.json();
    
    if (predictions.length > 0) {
      // Create recent predictions section
      addRecentPredictionsSection(predictions.slice(0, 3)); // Show max 3 recent predictions
    }
  } catch (error) {
    console.error('Error fetching predictions:', error);
  }
}

// Add recent predictions section to the page
function addRecentPredictionsSection(predictions) {
  const featuresSection = document.querySelector('.features');
  if (!featuresSection) return;
  
  // Create section element
  const recentPredictionsSection = document.createElement('section');
  recentPredictionsSection.className = 'recent-predictions';
  
  // Create container
  const container = document.createElement('div');
  container.className = 'container';
  
  // Add section title
  const title = document.createElement('h2');
  title.className = 'section-title';
  title.textContent = 'Your Recent Predictions';
  container.appendChild(title);
  
  // Create predictions grid
  const predictionsGrid = document.createElement('div');
  predictionsGrid.className = 'predictions-grid';
  
  // Add prediction cards
  predictions.forEach(prediction => {
    const card = createPredictionCard(prediction);
    predictionsGrid.appendChild(card);
  });
  
  // Add view all link
  const viewAllContainer = document.createElement('div');
  viewAllContainer.className = 'view-all-container';
  
  const viewAllLink = document.createElement('a');
  viewAllLink.href = '/profile#predictions';
  viewAllLink.className = 'view-all-link';
  viewAllLink.textContent = 'View All Predictions';
  
  viewAllContainer.appendChild(viewAllLink);
  
  // Assemble the section
  container.appendChild(predictionsGrid);
  container.appendChild(viewAllContainer);
  recentPredictionsSection.appendChild(container);
  
  // Insert section after features
  featuresSection.parentNode.insertBefore(recentPredictionsSection, featuresSection.nextSibling);
  
  // Add CSS for the new section
  const style = document.createElement('style');
  style.textContent = `
    .recent-predictions {
      padding: 5rem 0;
      background-color: var(--bg-primary);
    }
    
    .predictions-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
      gap: 2rem;
      margin-top: 3rem;
    }
    
    .prediction-card {
      background-color: var(--bg-secondary);
      border-radius: var(--radius-lg);
      padding: 2rem;
      box-shadow: var(--shadow);
      transition: transform var(--transition), box-shadow var(--transition);
    }
    
    .prediction-card:hover {
      transform: translateY(-5px);
      box-shadow: var(--shadow-md);
    }
    
    .prediction-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 1.5rem;
    }
    
    .prediction-title {
      font-size: 1.25rem;
      margin: 0;
      color: var(--text-primary);
    }
    
    .prediction-date {
      font-size: 0.875rem;
      color: var(--text-secondary);
    }
    
    .prediction-price {
      font-size: 1.75rem;
      font-weight: 700;
      color: var(--primary);
      margin-bottom: 1.5rem;
    }
    
    .prediction-details {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(100px, 1fr));
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    
    .prediction-detail-item {
      font-size: 0.875rem;
    }
    
    .detail-label {
      color: var(--text-secondary);
      margin-bottom: 0.25rem;
    }
    
    .detail-value {
      color: var(--text-primary);
      font-weight: 500;
    }
    
    .prediction-actions {
      display: flex;
      justify-content: center;
    }
    
    .view-all-container {
      text-align: center;
      margin-top: 2rem;
    }
    
    .view-all-link {
      color: var(--primary);
      font-weight: 500;
      text-decoration: none;
      transition: color var(--transition);
    }
    
    .view-all-link:hover {
      color: var(--primary-dark);
      text-decoration: underline;
    }
  `;
  document.head.appendChild(style);
}

// Create prediction card
function createPredictionCard(prediction) {
  const card = document.createElement('div');
  card.className = 'prediction-card';
  
  // Format date
  const date = new Date(prediction.created_at);
  const formattedDate = date.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric'
  });
  
  // Format price
  const formattedPrice = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0
  }).format(prediction.predicted_price);
  
  card.innerHTML = `
    <div class="prediction-header">
      <h3 class="prediction-title">${prediction.vehicle_brand} ${prediction.vehicle_model}</h3>
      <span class="prediction-date">${formattedDate}</span>
    </div>
    <div class="prediction-price">${formattedPrice}</div>
    <div class="prediction-details">
      <div class="prediction-detail-item">
        <div class="detail-label">Year</div>
        <div class="detail-value">${prediction.vehicle_year}</div>
      </div>
      <div class="prediction-detail-item">
        <div class="detail-label">Horsepower</div>
        <div class="detail-value">${prediction.prediction_data.horsepower || 'N/A'} hp</div>
      </div>
      <div class="prediction-detail-item">
        <div class="detail-label">Mileage</div>
        <div class="detail-value">${new Intl.NumberFormat().format(prediction.prediction_data.mileage || 0)}</div>
      </div>
    </div>
    <div class="prediction-actions">
      <a href="/profile#predictions" class="btn btn-secondary">View Details</a>
    </div>
  `;
  
  return card;
}