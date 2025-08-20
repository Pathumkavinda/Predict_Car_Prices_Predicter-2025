/**
 * charts.js - Charts and visualization functionality for Supercar Price Predictor
 * Uses Chart.js for creating interactive charts
 */

// Initialize charts when DOM is loaded
document.addEventListener('DOMContentLoaded', function() {
  // Check if Chart.js is loaded
  if (typeof Chart === 'undefined') {
    console.warn('Chart.js not loaded. Charts will not be displayed.');
    return;
  }
  
  // Set Chart.js defaults for consistent styling
  Chart.defaults.color = getComputedStyle(document.documentElement).getPropertyValue('--text-secondary').trim();
  Chart.defaults.font.family = "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";
  
  // Initialize charts where needed
  initializeDashboardCharts();
  initializePredictionCharts();
});

// Initialize charts for admin dashboard
function initializeDashboardCharts() {
  // Check if we're on the admin page
  if (!document.getElementById('registrations-chart') && !document.getElementById('brands-chart')) {
    return;
  }
  
  // Load dashboard data
  loadDashboardData()
    .then(data => {
      createRegistrationsChart(data.registrations);
      createBrandsChart(data.brands);
    })
    .catch(error => {
      console.error('Error loading dashboard data:', error);
      // Use sample data for demonstration
      createRegistrationsChartWithSampleData();
      createBrandsChartWithSampleData();
    });
}

// Load dashboard data from API
async function loadDashboardData() {
  try {
    // Check if Auth object is available
    if (typeof Auth === 'undefined') {
      throw new Error('Auth not available');
    }
    
    const response = await fetch('/admin/dashboard-data', {
      method: 'GET',
      headers: {
        'Authorization': `Bearer ${Auth.getToken()}`
      }
    });
    
    if (!response.ok) {
      throw new Error('Failed to load dashboard data');
    }
    
    return await response.json();
  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    throw error;
  }
}

// Create registrations chart with actual data
function createRegistrationsChart(registrationsData) {
  const ctx = document.getElementById('registrations-chart');
  if (!ctx) return;
  
  // Clear any placeholder content
  ctx.innerHTML = '';
  
  // Create canvas element
  const canvas = document.createElement('canvas');
  ctx.appendChild(canvas);
  
  // Get last 12 months for labels
  const months = [];
  const currentDate = new Date();
  for (let i = 11; i >= 0; i--) {
    const date = new Date(currentDate);
    date.setMonth(currentDate.getMonth() - i);
    months.push(date.toLocaleString('default', { month: 'short' }));
  }
  
  // Create chart
  new Chart(canvas, {
    type: 'line',
    data: {
      labels: months,
      datasets: [{
        label: 'New Registrations',
        data: registrationsData.data,
        backgroundColor: 'rgba(0, 123, 255, 0.2)',
        borderColor: 'rgba(0, 123, 255, 1)',
        borderWidth: 2,
        tension: 0.4,
        pointBackgroundColor: 'rgba(0, 123, 255, 1)'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(200, 200, 200, 0.1)'
          }
        },
        x: {
          grid: {
            display: false
          }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: 'top'
        },
        tooltip: {
          mode: 'index',
          intersect: false,
          callbacks: {
            title: function(tooltipItems) {
              return tooltipItems[0].label;
            },
            label: function(context) {
              return `New Users: ${context.raw}`;
            }
          }
        }
      }
    }
  });
}

// Create brands chart with actual data
function createBrandsChart(brandsData) {
  const ctx = document.getElementById('brands-chart');
  if (!ctx) return;
  
  // Clear any placeholder content
  ctx.innerHTML = '';
  
  // Create canvas element
  const canvas = document.createElement('canvas');
  ctx.appendChild(canvas);
  
  // Sort brands by prediction count
  const sortedBrands = Object.entries(brandsData.data)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8); // Take top 8
  
  const brandLabels = sortedBrands.map(item => item[0]);
  const brandCounts = sortedBrands.map(item => item[1]);
  
  // Colors for different brands
  const backgroundColors = [
    'rgba(255, 99, 132, 0.8)',
    'rgba(54, 162, 235, 0.8)',
    'rgba(255, 206, 86, 0.8)',
    'rgba(75, 192, 192, 0.8)',
    'rgba(153, 102, 255, 0.8)',
    'rgba(255, 159, 64, 0.8)',
    'rgba(199, 199, 199, 0.8)',
    'rgba(83, 102, 255, 0.8)'
  ];
  
  // Create chart
  new Chart(canvas, {
    type: 'bar',
    data: {
      labels: brandLabels,
      datasets: [{
        label: 'Number of Predictions',
        data: brandCounts,
        backgroundColor: backgroundColors,
        borderColor: 'rgba(255, 255, 255, 0.5)',
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(200, 200, 200, 0.1)'
          }
        },
        x: {
          grid: {
            display: false
          }
        }
      },
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              return `Predictions: ${context.raw.toLocaleString()}`;
            }
          }
        }
      }
    }
  });
}

// Create registrations chart with sample data (fallback)
function createRegistrationsChartWithSampleData() {
  const sampleData = {
    data: [45, 68, 92, 103, 120, 135, 148, 160, 172, 188, 210, 156]
  };
  
  createRegistrationsChart(sampleData);
}

// Create brands chart with sample data (fallback)
function createBrandsChartWithSampleData() {
  const sampleData = {
    data: {
      'Ferrari': 2850,
      'Lamborghini': 2340,
      'McLaren': 1980,
      'Porsche': 1650,
      'Bugatti': 520,
      'Aston Martin': 610,
      'Koenigsegg': 210,
      'Pagani': 129
    }
  };
  
  createBrandsChart(sampleData);
}

// Initialize charts for prediction page
function initializePredictionCharts() {
  // Check if we're on a page with prediction charts
  if (!document.getElementById('price-history-chart') && !document.getElementById('brand-comparison-chart')) {
    return;
  }
  
  // If we have prediction charts, initialize them
  createPriceHistoryChart();
  createBrandComparisonChart();
}

// Create price history chart
function createPriceHistoryChart() {
  const ctx = document.getElementById('price-history-chart');
  if (!ctx) return;
  
  // Sample data - in real app, this would come from an API
  const historyData = {
    labels: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    values: [320000, 325000, 328000, 330000, 335000, 340000, 345000, 342000, 350000, 355000, 358000, 360000]
  };
  
  // Clear any placeholder content
  ctx.innerHTML = '';
  
  // Create canvas element
  const canvas = document.createElement('canvas');
  ctx.appendChild(canvas);
  
  // Create chart
  new Chart(canvas, {
    type: 'line',
    data: {
      labels: historyData.labels,
      datasets: [{
        label: 'Average Price',
        data: historyData.values,
        fill: true,
        backgroundColor: 'rgba(0, 123, 255, 0.1)',
        borderColor: 'rgba(0, 123, 255, 1)',
        borderWidth: 2,
        tension: 0.4,
        pointBackgroundColor: 'rgba(0, 123, 255, 1)'
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: false,
          grid: {
            color: 'rgba(200, 200, 200, 0.1)'
          },
          ticks: {
            callback: function(value) {
              return '$' + value.toLocaleString();
            }
          }
        },
        x: {
          grid: {
            display: false
          }
        }
      },
      plugins: {
        legend: {
          display: true,
          position: 'top'
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              return 'Price: $' + context.raw.toLocaleString();
            }
          }
        }
      }
    }
  });
}

// Create brand comparison chart
function createBrandComparisonChart() {
  const ctx = document.getElementById('brand-comparison-chart');
  if (!ctx) return;
  
  // Sample data - in real app, this would come from an API
  const comparisonData = {
    labels: ['Ferrari', 'Lamborghini', 'McLaren', 'Porsche', 'Aston Martin'],
    values: [375000, 350000, 320000, 280000, 310000]
  };
  
  // Clear any placeholder content
  ctx.innerHTML = '';
  
  // Create canvas element
  const canvas = document.createElement('canvas');
  ctx.appendChild(canvas);
  
  // Colors for different brands
  const backgroundColors = [
    'rgba(255, 99, 132, 0.8)',
    'rgba(54, 162, 235, 0.8)',
    'rgba(255, 206, 86, 0.8)',
    'rgba(75, 192, 192, 0.8)',
    'rgba(153, 102, 255, 0.8)'
  ];
  
  // Create chart
  new Chart(canvas, {
    type: 'bar',
    data: {
      labels: comparisonData.labels,
      datasets: [{
        label: 'Average Price',
        data: comparisonData.values,
        backgroundColor: backgroundColors,
        borderColor: 'rgba(255, 255, 255, 0.5)',
        borderWidth: 1
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        y: {
          beginAtZero: true,
          grid: {
            color: 'rgba(200, 200, 200, 0.1)'
          },
          ticks: {
            callback: function(value) {
              return '$' + value.toLocaleString();
            }
          }
        },
        x: {
          grid: {
            display: false
          }
        }
      },
      plugins: {
        legend: {
          display: false
        },
        tooltip: {
          callbacks: {
            label: function(context) {
              return 'Avg. Price: $' + context.raw.toLocaleString();
            }
          }
        }
      }
    }
  });
}