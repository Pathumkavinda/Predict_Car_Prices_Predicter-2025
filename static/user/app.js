/**
 * app.js - Consolidated JavaScript file for Supercar Price Predictor
 * All site functionality in a single file with proper error handling
 */

// Use an IIFE to prevent global scope pollution and variable redeclaration
(function() {
  // Only create global objects if they don't already exist
  if (typeof window.SupercarApp === 'undefined') {
    console.log('Initializing SupercarApp...');
    
    // Create namespace for our app
    window.SupercarApp = {};
    
    // Initialize on DOM load
    document.addEventListener('DOMContentLoaded', function() {
      console.log('Supercar Predictor App initialized');
      
      // Debug token state
      const savedToken = localStorage.getItem('access_token');
      if (savedToken) {
        console.log('Found saved token:', savedToken.substring(0, 15) + '...');
        // Check if token has correct format (should have 3 segments separated by dots)
        if (!savedToken.includes('.') || savedToken.split('.').length !== 3) {
          console.warn('Token appears to be invalid format, clearing it');
          localStorage.removeItem('access_token');
        }
      } else {
        console.log('No token found, user not logged in');
      }
      
      // Initialize authentication
      initAuth();
      
      // Set up page-specific initialization based on current page
      setupPageSpecificFunctions();
    });

    // --------------------------------------
    // Authentication functionality
    // --------------------------------------
    window.SupercarApp.Auth = {
      // Token management with improved validation
      getToken: function() {
        const token = localStorage.getItem('access_token');
        // Only return if it's a valid-looking token
        if (token && (token.includes('.'))) {
          return token;
        }
        return null;
      },
      
      setToken: function(token) {
        if (!token) return;
        
        // Make sure token is properly formatted with Bearer prefix
        const formattedToken = token.startsWith('Bearer ') 
          ? token 
          : `Bearer ${token}`;
          
        localStorage.setItem('access_token', formattedToken);
        console.log('Token saved:', formattedToken.substring(0, 15) + '...');
      },
      
      removeToken: function() {
        localStorage.removeItem('access_token');
        console.log('Token removed');
      },
      
      // User info management with better error handling and token expiration handling
      getUserInfo: async function() {
        const token = this.getToken();
        if (!token) {
          console.log('No token found, user not logged in');
          return null;
        }
        
        try {
          // Make sure we have a correctly formatted token
          const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
          
          console.log('Fetching user info with token');
          const response = await fetch('/users/me', {
            method: 'GET',
            headers: {
              'Authorization': authHeader
            }
          });
          
          if (response.ok) {
            const userData = await response.json();
            console.log('User info retrieved successfully');
            return userData;
          } else {
            console.error('Failed to get user info', response.status);
            if (response.status === 401 || response.status === 403) {
              console.log('Unauthorized, removing invalid token');
              this.removeToken();
              
              // Set expired flag to indicate session expired
              sessionStorage.setItem('session_expired', 'true');
              sessionStorage.setItem('just_logged_out', 'true');
              
              // Redirect to login page with expired flag
              window.location.href = '/login?expired=true';
            }
            return null;
          }
        } catch (error) {
          console.error('Error getting user info:', error);
          
          // Handle network errors or other issues by clearing token
          this.removeToken();
          sessionStorage.setItem('just_logged_out', 'true');
          return null;
        }
      },
      
      // Check if user is logged in
      isLoggedIn: function() {
        return !!this.getToken();
      },
      
      // Check if user is admin
      isAdmin: async function() {
        const user = await this.getUserInfo();
        return user && user.role === 'admin';
      },
      
      // Logout functionality with fix for form field persistence
      logout: function() {
        // Clear localStorage token
        this.removeToken();
        
        // Set a flag to indicate user has just logged out
        sessionStorage.setItem('just_logged_out', 'true');
        
        // Also call the logout endpoint to clear cookie
        fetch('/users/logout', { method: 'POST' })
            .then(() => {
                console.log('Logged out and cookie cleared');
                window.location.href = '/login';
            })
            .catch(error => {
                console.error('Error during logout:', error);
                // Navigate anyway
                window.location.href = '/login';
            });
      },
      
      // Redirect to appropriate dashboard based on user role
      redirectToDashboard: async function() {
        const user = await this.getUserInfo();
        if (user) {
          if (user.role === 'admin') {
            window.location.href = '/admin';
          } else {
            window.location.href = '/profile';
          }
        } else {
          window.location.href = '/login';
        }
      }
    };
    
    // Assign a shorter alias for easier use within this file
    const Auth = window.SupercarApp.Auth;
    window.Auth = Auth;

    // Initialize authentication UI with token validation check
    async function initAuth() {
      // First, check if token is valid by making a test request
      if (Auth.isLoggedIn()) {
        console.log('Validating token...');
        try {
          const user = await Auth.getUserInfo();
          // If user is null, token was invalid and getUserInfo has already handled redirection
          if (!user) {
            console.log('Token validation failed, already handled in getUserInfo');
          }
        } catch (error) {
          console.error('Error validating token:', error);
          // Safety measure - remove token and set logout flag
          Auth.removeToken();
          sessionStorage.setItem('just_logged_out', 'true');
        }
      }
      const loggedOutMenu = document.getElementById('logged-out-menu');
      const loggedInMenu = document.getElementById('logged-in-menu');
      const adminLink = document.getElementById('admin-link');
      const userIcon = document.getElementById('user-icon');
      const logoutLink = document.getElementById('logout-link');
      const profileLink = document.getElementById('profile-link');
      
      if (!loggedOutMenu && !loggedInMenu) {
        // Not on a page with authentication UI
        console.log('No auth UI elements found on page');
        return;
      }
      
      console.log('Initializing authentication UI');
      
      if (Auth.isLoggedIn()) {
        console.log('Token found, checking if valid...');
        // Fetch user info when logged in
        const user = await Auth.getUserInfo();
        
        if (user) {
          console.log('User authenticated:', user.username);
          
          // Update UI for logged-in state
          if (loggedOutMenu) loggedOutMenu.style.display = 'none';
          if (loggedInMenu) loggedInMenu.style.display = 'block';
          
          // Show admin link if user is admin
          if (adminLink && user.role === 'admin') {
            adminLink.style.display = 'block';
          }
          
          // Update profile link text with username
          if (profileLink) {
            profileLink.textContent = user.username;
            profileLink.title = `Logged in as ${user.username}`;
          }
          
          // Add active class to user icon
          if (userIcon) {
            userIcon.classList.add('active');
            userIcon.title = `Logged in as ${user.username}`;
          }
          
          // Setup logout link
          if (logoutLink) {
            logoutLink.addEventListener('click', function(e) {
              e.preventDefault();
              Auth.logout();
            });
          }
          
          // Update any user display elements
          const userDisplays = document.querySelectorAll('.user-display');
          userDisplays.forEach(display => {
            display.textContent = user.username;
          });
          
        } else {
          // Token invalid, show logged-out state
          console.log('Invalid token or user info not available, showing logged-out state');
          if (loggedOutMenu) loggedOutMenu.style.display = 'block';
          if (loggedInMenu) loggedInMenu.style.display = 'none';
        }
      } else {
        // Not logged in
        console.log('No valid token, showing logged-out state');
        if (loggedOutMenu) loggedOutMenu.style.display = 'block';
        if (loggedInMenu) loggedInMenu.style.display = 'none';
      }
      
      // Set up user dropdown
      setupUserDropdown();
      
      // Set up mobile menu
      setupMobileMenu();
    }

    // Handle user dropdown toggle
    function setupUserDropdown() {
      const userIcon = document.getElementById('user-icon');
      const userDropdown = document.getElementById('user-dropdown');
      
      if (userIcon && userDropdown) {
        // Remove any existing event listeners to prevent duplicates
        const newUserIcon = userIcon.cloneNode(true);
        userIcon.parentNode.replaceChild(newUserIcon, userIcon);
        
        newUserIcon.addEventListener('click', function(e) {
          e.preventDefault();
          userDropdown.classList.toggle('active');
        });
        
        // Close dropdown when clicking outside
        document.addEventListener('click', function(e) {
          if (!newUserIcon.contains(e.target) && !userDropdown.contains(e.target)) {
            userDropdown.classList.remove('active');
          }
        });
      }
    }

    // Setup mobile menu toggle
    function setupMobileMenu() {
      const mobileMenuToggle = document.getElementById('mobile-menu-toggle');
      const mainNav = document.querySelector('.main-nav');
      
      if (mobileMenuToggle && mainNav) {
        // Remove any existing event listeners to prevent duplicates
        const newMobileMenuToggle = mobileMenuToggle.cloneNode(true);
        mobileMenuToggle.parentNode.replaceChild(newMobileMenuToggle, mobileMenuToggle);
        
        newMobileMenuToggle.addEventListener('click', function() {
          mainNav.classList.toggle('active');
          newMobileMenuToggle.classList.toggle('active');
        });
      }
    }

    // --------------------------------------
    // Login functionality
    // --------------------------------------
    function initLoginPage() {
      console.log('Login page initialized');
      
      // Check if already logged in
      if (Auth.isLoggedIn()) {
        console.log('Already logged in, redirecting to home');
        window.location.href = '/home';
        return;
      }
      
      // Get URL parameters
      const urlParams = new URLSearchParams(window.location.search);
      if (urlParams.has('expired')) {
        showMessage('Your session has expired. Please log in again.', 'error');
        // Clear any stale token just in case
        Auth.removeToken();
      }
      
      // Login form
      const loginForm = document.getElementById('login-form');
      if (!loginForm) {
        console.error('Login form not found on page');
        return;
      }
      
      // Check if user just logged out and clear form fields
      const justLoggedOut = sessionStorage.getItem('just_logged_out');
      // Check for session expiry too (which also sets just_logged_out)
      const sessionExpired = sessionStorage.getItem('session_expired');
      
      if (justLoggedOut === 'true') {
        console.log('User just logged out, clearing form fields');
        // Clear the flags
        sessionStorage.removeItem('just_logged_out');
        if (sessionExpired === 'true') {
          sessionStorage.removeItem('session_expired');
        }
        
        // Wait a brief moment for autofill to occur before clearing
        setTimeout(() => {
          // Clear username and password fields
          const usernameInput = document.getElementById('username');
          const passwordInput = document.getElementById('password');
          
          if (usernameInput) {
            usernameInput.value = '';
            if (usernameInput.parentElement) {
              usernameInput.parentElement.classList.remove('focused');
            }
          }
          
          if (passwordInput) {
            passwordInput.value = '';
            if (passwordInput.parentElement) {
              passwordInput.parentElement.classList.remove('focused');
            }
          }
        }, 100);
      }
      
      // Fix for autocomplete styling issues
      const inputFields = document.querySelectorAll('input[type="text"], input[type="password"], input[type="email"]');
      inputFields.forEach(input => {
        input.addEventListener('focus', function() {
          if (this.parentElement) {
            this.parentElement.classList.add('focused');
          }
        });
        
        input.addEventListener('blur', function() {
          if (this.parentElement && !this.value) {
            this.parentElement.classList.remove('focused');
          }
        });
        
        // Initialize state for fields with values (e.g., from autocomplete)
        if (input.value && input.parentElement) {
          input.parentElement.classList.add('focused');
        }
      });
      
      console.log('Login form found, setting up submit handler');
      
      // Remove any existing event listener
      const newLoginForm = loginForm.cloneNode(true);
      loginForm.parentNode.replaceChild(newLoginForm, loginForm);
      
      newLoginForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Get form values
        const usernameInput = document.getElementById('username');
        const passwordInput = document.getElementById('password');
        
        if (!usernameInput || !passwordInput) {
          showMessage('Form fields not found.', 'error');
          return;
        }
        
        const username = usernameInput.value.trim();
        const password = passwordInput.value;
        
        // Basic validation
        if (!username || !password) {
          showMessage('Please enter both username and password.', 'error');
          return;
        }
        
        // Show loading state
        const submitButton = newLoginForm.querySelector('button[type="submit"]');
        if (!submitButton) {
          showMessage('Submit button not found.', 'error');
          return;
        }
        
        const originalButtonText = submitButton.innerHTML;
        submitButton.disabled = true;
        submitButton.innerHTML = `
          <div class="spinner"></div>
          Logging in...
        `;
        
        try {
          console.log('Attempting login...');
          
          // Create form data for token endpoint
          const formData = new URLSearchParams();
          formData.append('username', username);
          formData.append('password', password);
          
          // Make token request
          const response = await fetch('/users/token', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/x-www-form-urlencoded'
            },
            body: formData
          });
          
          // Reset button
          submitButton.disabled = false;
          submitButton.innerHTML = originalButtonText;
          
          if (response.ok) {
            const data = await response.json();
            console.log('Login successful, received token');
            
            // Save token with proper format
            const tokenWithPrefix = data.access_token.startsWith('Bearer ') 
              ? data.access_token 
              : `Bearer ${data.access_token}`;
              
            Auth.setToken(tokenWithPrefix);
            
            // Show success message
            showMessage('Login successful! Redirecting to home page...', 'success');
            
            // Redirect to home
            setTimeout(function() {
              window.location.href = '/home';
            }, 1000);
          } else {
            // Show error message
            try {
              const errorData = await response.json();
              showMessage(errorData.detail || 'Login failed. Please check your credentials.', 'error');
            } catch (parseError) {
              showMessage('Login failed. Please check your credentials.', 'error');
            }
          }
        } catch (error) {
          // Reset button
          submitButton.disabled = false;
          submitButton.innerHTML = originalButtonText;
          
          // Show error message
          showMessage('An error occurred during login. Please try again.', 'error');
          console.error('Login error:', error);
        }
      });
      
      // Fix for Enter key
      const passwordInput = document.getElementById('password');
      if (passwordInput) {
        passwordInput.addEventListener('keypress', function(e) {
          if (e.key === 'Enter') {
            e.preventDefault();
            newLoginForm.dispatchEvent(new Event('submit'));
          }
        });
      }
    }

    // --------------------------------------
    // Signup functionality
    // --------------------------------------
    function initSignupPage() {
      console.log('Signup page initialized');
      
      // Check if already logged in
      if (Auth.isLoggedIn()) {
        window.location.href = '/home';
        return;
      }
      
      // Check if user just logged out and clear form fields
      const justLoggedOut = sessionStorage.getItem('just_logged_out');
      // Check for session expiry too (which also sets just_logged_out)
      const sessionExpired = sessionStorage.getItem('session_expired');
      
      if (justLoggedOut === 'true') {
        console.log('User just logged out, clearing signup form fields');
        // Clear the flags
        sessionStorage.removeItem('just_logged_out');
        if (sessionExpired === 'true') {
          sessionStorage.removeItem('session_expired');
        }
        
        // Wait a brief moment for autofill to occur before clearing
        setTimeout(() => {
          // Clear all input fields in the signup form
          const formInputs = ['username', 'email', 'first_name', 'last_name', 'password'];
          formInputs.forEach(fieldId => {
            const input = document.getElementById(fieldId);
            if (input) {
              input.value = '';
              if (input.parentElement) {
                input.parentElement.classList.remove('focused');
              }
            }
          });
        }, 100);
      }
      
      const signupForm = document.getElementById('signup-form');
      if (!signupForm) {
        console.error('Signup form not found on page');
        return;
      }
      
      // Remove any existing event listener
      const newSignupForm = signupForm.cloneNode(true);
      signupForm.parentNode.replaceChild(newSignupForm, signupForm);
      
      newSignupForm.addEventListener('submit', async function(e) {
        e.preventDefault();
        
        // Get form values
        const formData = {
          username: document.getElementById('username')?.value.trim() || '',
          email: document.getElementById('email')?.value.trim() || '',
          first_name: document.getElementById('first_name')?.value.trim() || '',
          last_name: document.getElementById('last_name')?.value.trim() || '',
          password: document.getElementById('password')?.value || ''
        };
        
        // Basic validation
        if (!formData.username || !formData.email || !formData.password) {
          showMessage('Please fill all required fields.', 'error');
          return;
        }
        
        // Show loading state
        const submitButton = newSignupForm.querySelector('button[type="submit"]');
        if (!submitButton) {
          showMessage('Submit button not found.', 'error');
          return;
        }
        
        const originalButtonText = submitButton.innerHTML;
        submitButton.disabled = true;
        submitButton.innerHTML = '<div class="spinner"></div> Creating account...';
        
        try {
          const response = await fetch('/users/register', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(formData)
          });
          
          // Reset button
          submitButton.disabled = false;
          submitButton.innerHTML = originalButtonText;
          
          if (response.ok) {
            showMessage('Account created successfully! <a href="/login">Login here</a>', 'success');
            newSignupForm.reset();
          } else {
            try {
              const error = await response.json();
              showMessage(error.detail || 'Signup failed. Please try again.', 'error');
            } catch (parseError) {
              showMessage('Signup failed. Please try again.', 'error');
            }
          }
        } catch (error) {
          // Reset button
          submitButton.disabled = false;
          submitButton.innerHTML = originalButtonText;
          
          showMessage('An error occurred during signup. Please try again.', 'error');
          console.error('Signup error:', error);
        }
      });
    }

    // Show message in the message container
    function showMessage(message, type) {
      const messageContainer = document.getElementById('auth-message');
      if (!messageContainer) {
        console.error('Message container not found');
        return;
      }
      
      console.log(`Auth message (${type}):`, message);
      
      messageContainer.innerHTML = message; // Use innerHTML to support links in messages
      messageContainer.className = 'auth-message';
      messageContainer.classList.add(type);
      messageContainer.style.display = 'block';
      
      // Scroll to message
      messageContainer.scrollIntoView({ behavior: 'smooth', block: 'center' });
      
      // Auto-hide success messages after 5 seconds
      if (type === 'success') {
        setTimeout(function() {
          messageContainer.style.display = 'none';
        }, 5000);
      }
    }

    // --------------------------------------
    // Common utility functions
    // --------------------------------------
    
    // Show notification
    window.SupercarApp.showNotification = function(message, type = 'info') {
      // Create notification if it doesn't exist
      let notification = document.getElementById('app-notification');
      if (!notification) {
        notification = document.createElement('div');
        notification.id = 'app-notification';
        document.body.appendChild(notification);
      }
      
      // Set notification content and class
      notification.innerHTML = message;
      notification.className = `notification ${type}`;
      notification.style.display = 'block';
      
      // Auto-hide after 3 seconds
      setTimeout(() => {
        notification.style.display = 'none';
      }, 3000);
    };

    // --------------------------------------
    // Page-specific initializations
    // --------------------------------------
    function setupPageSpecificFunctions() {
      // Get current page path
      const path = window.location.pathname;
      
      console.log('Current page path:', path);
      
      // Initialize page-specific functionality based on path
      if (path === '/login' || path.includes('login.html')) {
        initLoginPage();
      } else if (path === '/signup' || path.includes('signup.html')) {
        initSignupPage();
      }
      // Add other page initializations as needed
    }

    // Site-wide image fallback
    (function () {
      const fallback = "/static/user/images/profile-placeholder.jpg";
      function bind(img){
        if (!img || img.dataset._fb) return;
        img.dataset._fb = "1";
        img.addEventListener("error", function () {
          if (img.src.endsWith("profile-placeholder.jpg")) return;
          img.src = fallback;
        });
      }
      function init(){
        document.querySelectorAll('img').forEach((i)=>{
          if (i.src && i.src.includes("/static/user/images/")) bind(i);
        });
        new MutationObserver((muts)=>{
          muts.forEach((m)=>{
            m.addedNodes.forEach((n)=>{
              if (n.tagName === "IMG") bind(n);
              else if (n.querySelectorAll) n.querySelectorAll("img").forEach(bind);
            });
          });
        }).observe(document.documentElement,{childList:true,subtree:true});
      }
      if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
    })();
  } else {
    console.log("SupercarApp already initialized - skipping duplicate initialization");
  }
})(); 