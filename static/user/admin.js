/**
 * admin.js - Admin dashboard functionality for Supercar Price Predictor
 */

document.addEventListener('DOMContentLoaded', function() {
  // First check if the Auth module is available
  if (!window.SupercarApp || !window.SupercarApp.Auth) {
    console.error('Auth module not found. Make sure app.js is loaded before admin.js');
    showError('Authentication error. Please refresh the page and try again.');
    return;
  }
  
  // Create a local reference to Auth for convenience
  const Auth = window.SupercarApp.Auth;
  
  // First check if user is admin
  checkAdminAccess(Auth);
  
  // Set up tab switching
  setupTabs();
  
  // Initialize user management
  initUserManagement(Auth);
  
  // Initialize contact submissions
  initContactSubmissions(Auth);
  
  // Initialize statistics
  initStatistics(Auth);
  
  // Set up modal functionality
  setupModals();
});

// Check if user has admin access
async function checkAdminAccess(Auth) {
  try {
    const isAdmin = await Auth.isAdmin();
    
    if (!isAdmin) {
      // Redirect to home if not admin
      window.location.href = '/';
    }
  } catch (error) {
    console.error('Admin access check error:', error);
    showError('Authentication error. Please try again later.');
  }
}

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
      sessionStorage.setItem('active_admin_tab', targetTab);
    });
  });
  
  // Restore active tab from sessionStorage
  const activeTab = sessionStorage.getItem('active_admin_tab');
  if (activeTab) {
    const tab = document.querySelector(`.tab-item[data-tab="${activeTab}"]`);
    if (tab) tab.click();
  }
}

// Initialize user management functionality
function initUserManagement(Auth) {
  // Elements
  const usersTbody = document.getElementById('users-tbody');
  const userSearch = document.getElementById('user-search');
  const usersMessage = document.getElementById('users-message');
  
  if (!usersTbody) {
    console.warn('Users table body not found');
    return;
  }
  
  // Load users data
  async function loadUsers() {
    try {
      // Show loading state
      usersTbody.innerHTML = `
        <tr>
          <td colspan="7" class="loading-cell">
            <div class="loader">Loading users...</div>
          </td>
        </tr>
      `;
      
      // Get token
      const token = Auth.getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      // Try to fetch users from the API
      let users = [];
      let apiSuccess = false;
      
      try {
        // Use the correct API endpoint based on your FastAPI routes
        const response = await fetch('/users', {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        
        if (response.ok) {
          users = await response.json();
          apiSuccess = true;
        } else {
          console.warn('API returned error status:', response.status);
        }
      } catch (apiError) {
        console.warn('API fetch failed:', apiError);
      }
      
      // If API failed, try to get user info from the current session
      if (!apiSuccess) {
        // Get current user
        const currentUser = await Auth.getUserInfo();
        if (currentUser) {
          console.log('Using current user info as fallback');
          users = [currentUser];
        } else {
          console.warn('Could not get current user info');
          // Fall back to sample data
          users = getSampleUsers();
        }
      }
      
      // Display users
      renderUsers(users);
      
      // Setup search functionality
      if (userSearch) {
        // Remove existing listeners
        const newUserSearch = userSearch.cloneNode(true);
        userSearch.parentNode.replaceChild(newUserSearch, userSearch);
        
        newUserSearch.addEventListener('input', function() {
          filterUsers(users, this.value);
        });
      }
      
    } catch (error) {
      console.error('Error loading users:', error);
      usersTbody.innerHTML = `
        <tr>
          <td colspan="7" class="error-cell">
            Failed to load users. Please try again.
          </td>
        </tr>
      `;
      
      // For demo purposes, show sample data if API fails
      renderUsers(getSampleUsers());
    }
  }
  
  // Get sample users for fallback
  function getSampleUsers() {
    return [
      {
        id: 1,
        username: 'admin',
        email: 'admin@supercarpredictor.com',
        first_name: 'Admin',
        last_name: 'User',
        role: 'admin',
        created_at: '2024-01-01T00:00:00Z',
        is_active: true
      },
      {
        id: 2,
        username: 'johndoe',
        email: 'john.doe@example.com',
        first_name: 'John',
        last_name: 'Doe',
        role: 'user',
        created_at: '2024-01-15T00:00:00Z',
        is_active: true
      },
      {
        id: 3,
        username: 'janedoe',
        email: 'jane.doe@example.com',
        first_name: 'Jane',
        last_name: 'Doe',
        role: 'user',
        created_at: '2024-02-01T00:00:00Z',
        is_active: true
      }
    ];
  }
  
  // Render users table
  function renderUsers(users) {
    if (!users || users.length === 0) {
      usersTbody.innerHTML = `
        <tr>
          <td colspan="7" class="empty-cell">
            No users found.
          </td>
        </tr>
      `;
      return;
    }
    
    // Sort users by ID
    users.sort((a, b) => a.id - b.id);
    
    // Clear table
    usersTbody.innerHTML = '';
    
    // Add each user row
    users.forEach(user => {
      const row = document.createElement('tr');
      row.dataset.id = user.id;
      
      // Format joined date
      const joinedDate = new Date(user.created_at).toLocaleDateString();
      
      row.innerHTML = `
        <td>${user.id}</td>
        <td>${user.username}</td>
        <td>${user.email}</td>
        <td>${user.first_name || ''} ${user.last_name || ''}</td>
        <td>
          <span class="user-role ${user.role}">${user.role}</span>
        </td>
        <td>${joinedDate}</td>
        <td class="actions-cell">
          <button class="btn btn-small edit-user" data-id="${user.id}">Edit</button>
          <button class="btn btn-small btn-danger delete-user" data-id="${user.id}" data-username="${user.username}">Delete</button>
        </td>
      `;
      
      usersTbody.appendChild(row);
    });
    
    // Add event listeners to action buttons
    setupUserActionButtons();
  }
  
  // Filter users based on search term
  function filterUsers(users, searchTerm) {
    if (!searchTerm) {
      renderUsers(users);
      return;
    }
    
    searchTerm = searchTerm.toLowerCase();
    
    const filteredUsers = users.filter(user => 
      user.username.toLowerCase().includes(searchTerm) ||
      user.email.toLowerCase().includes(searchTerm) ||
      (user.first_name && user.first_name.toLowerCase().includes(searchTerm)) ||
      (user.last_name && user.last_name.toLowerCase().includes(searchTerm))
    );
    
    renderUsers(filteredUsers);
  }
  
  // Setup user action buttons
  function setupUserActionButtons() {
    // Edit user buttons
    const editButtons = document.querySelectorAll('.edit-user');
    editButtons.forEach(button => {
      button.addEventListener('click', function() {
        const userId = this.getAttribute('data-id');
        // This would open an edit modal in a real implementation
        alert(`Edit user functionality will be implemented in a future update. User ID: ${userId}`);
      });
    });
    
    // Delete user buttons
    const deleteButtons = document.querySelectorAll('.delete-user');
    deleteButtons.forEach(button => {
      button.addEventListener('click', function() {
        const userId = this.getAttribute('data-id');
        const username = this.getAttribute('data-username');
        
        // Set the user info in the delete confirmation modal
        const deleteUserName = document.getElementById('delete-user-name');
        if (deleteUserName) deleteUserName.textContent = username;
        
        // Show delete confirmation modal
        const deleteUserModal = document.getElementById('delete-user-modal');
        if (deleteUserModal) {
          deleteUserModal.classList.add('active');
          deleteUserModal.dataset.userId = userId;
        }
      });
    });
  }
  
  // Handle user deletion confirmation
  function setupUserDeleteConfirmation() {
    const deleteUserModal = document.getElementById('delete-user-modal');
    const deleteUserConfirm = document.getElementById('delete-user-confirm');
    const deleteUserCancel = document.getElementById('delete-user-cancel');
    const deleteUserModalClose = document.getElementById('delete-user-modal-close');
    
    if (!deleteUserModal) {
      console.warn('Delete user modal not found');
      return;
    }
    
    if (deleteUserConfirm) {
      deleteUserConfirm.addEventListener('click', async function() {
        const userId = deleteUserModal.dataset.userId;
        
        if (!userId) {
          closeDeleteModal();
          return;
        }
        
        try {
          // Get token
          const token = Auth.getToken();
          if (!token) {
            throw new Error('No authentication token available');
          }
          
          let success = false;
          
          // Try the API call
          try {
            const response = await fetch(`/users/${userId}`, {
              method: 'DELETE',
              headers: {
                'Authorization': `Bearer ${token}`
              }
            });
            
            if (response.ok) {
              success = true;
            }
          } catch (apiError) {
            console.warn('API call failed:', apiError);
          }
          
          // Close modal
          closeDeleteModal();
          
          if (success) {
            // Remove user row from table
            const userRow = document.querySelector(`tr[data-id="${userId}"]`);
            if (userRow) userRow.remove();
            
            // Show success message
            showMessage(usersMessage, 'success', 'User deleted successfully');
          } else {
            // For demo, still remove the row but show warning
            const userRow = document.querySelector(`tr[data-id="${userId}"]`);
            if (userRow) userRow.remove();
            
            showMessage(usersMessage, 'warning', 'User would be deleted in production environment');
          }
          
        } catch (error) {
          console.error('Error deleting user:', error);
          closeDeleteModal();
          
          // Show error message
          showMessage(usersMessage, 'error', 'Failed to delete user');
        }
      });
    }
    
    // Cancel and close buttons
    if (deleteUserCancel) {
      deleteUserCancel.addEventListener('click', closeDeleteModal);
    }
    
    if (deleteUserModalClose) {
      deleteUserModalClose.addEventListener('click', closeDeleteModal);
    }
    
    // Helper function to close modal
    function closeDeleteModal() {
      if (deleteUserModal) {
        deleteUserModal.classList.remove('active');
        deleteUserModal.dataset.userId = '';
      }
    }
  }
  
  // Initialize user management
  loadUsers();
  setupUserDeleteConfirmation();
}

// Initialize contact submissions functionality
function initContactSubmissions(Auth) {
  // Elements
  const contactsTbody = document.getElementById('contacts-tbody');
  const contactFilter = document.getElementById('contact-filter');
  const contactsMessage = document.getElementById('contacts-message');
  
  if (!contactsTbody) {
    console.warn('Contacts table body not found');
    return;
  }
  
  // Load contacts data
  async function loadContacts() {
    try {
      // Show loading state
      contactsTbody.innerHTML = `
        <tr>
          <td colspan="7" class="loading-cell">
            <div class="loader">Loading submissions...</div>
          </td>
        </tr>
      `;
      
      // Get token
      const token = Auth.getToken();
      if (!token) {
        throw new Error('No authentication token available');
      }
      
      // Try to fetch contacts from API
      let contacts = [];
      let apiSuccess = false;
      
      try {
        // Use the correct API endpoint based on your FastAPI routes
        const response = await fetch('/contacts', {
          method: 'GET',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
        
        if (response.ok) {
          contacts = await response.json();
          apiSuccess = true;
        }
      } catch (apiError) {
        console.warn('Contact API fetch failed:', apiError);
      }
      
      // If API failed, use sample data
      if (!apiSuccess) {
        contacts = getSampleContacts();
      }
      
      // Display contacts
      renderContacts(contacts);
      
      // Setup filter functionality
      if (contactFilter) {
        // Remove existing listeners
        const newContactFilter = contactFilter.cloneNode(true);
        contactFilter.parentNode.replaceChild(newContactFilter, contactFilter);
        
        newContactFilter.addEventListener('change', function() {
          filterContacts(contacts, this.value);
        });
      }
      
    } catch (error) {
      console.error('Error loading contacts:', error);
      contactsTbody.innerHTML = `
        <tr>
          <td colspan="7" class="error-cell">
            Failed to load contact submissions. Please try again.
          </td>
        </tr>
      `;
      
      // For demo purposes, show sample data if API fails
      renderContacts(getSampleContacts());
    }
  }
  
  // Get sample contacts for fallback
  function getSampleContacts() {
    return [
      {
        id: 1,
        name: 'John Smith',
        email: 'john.smith@example.com',
        subject: 'Price Inquiry',
        message: 'I have a 2019 Ferrari 488 Pista and would like to know its current market value.',
        created_at: '2024-07-25T14:30:00Z',
        read: false
      },
      {
        id: 2,
        name: 'Emily Johnson',
        email: 'emily.johnson@example.com',
        subject: 'Feature Request',
        message: 'I love your tool! Would it be possible to add support for McLaren models from the 1990s?',
        created_at: '2024-07-20T09:15:00Z',
        read: true
      },
      {
        id: 3,
        name: 'Michael Chen',
        email: 'michael.chen@example.com',
        subject: 'API Access',
        message: 'I\'m interested in using your prediction API for my dealership website. What are the pricing options?',
        created_at: '2024-07-18T16:45:00Z',
        read: true
      },
      {
        id: 4,
        name: 'Sarah Williams',
        email: 'sarah.williams@example.com',
        subject: 'Account Issue',
        message: 'I\'m having trouble logging into my account. Can you help me reset my password?',
        created_at: '2024-07-15T11:20:00Z',
        read: false
      }
    ];
  }
  
  // Render contacts table
  function renderContacts(contacts) {
    if (!contacts || contacts.length === 0) {
      contactsTbody.innerHTML = `
        <tr>
          <td colspan="7" class="empty-cell">
            No contact submissions found.
          </td>
        </tr>
      `;
      return;
    }
    
    // Sort contacts by date (newest first)
    contacts.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    // Clear table
    contactsTbody.innerHTML = '';
    
    // Add each contact row
    contacts.forEach(contact => {
      const row = document.createElement('tr');
      row.dataset.id = contact.id;
      
      // Format date
      const submissionDate = new Date(contact.created_at).toLocaleDateString();
      
      row.innerHTML = `
        <td>${contact.id}</td>
        <td>${contact.name}</td>
        <td>${contact.email}</td>
        <td>${contact.subject}</td>
        <td>${submissionDate}</td>
        <td>
          <span class="contact-status ${contact.read ? 'read' : 'unread'}">${contact.read ? 'Read' : 'Unread'}</span>
        </td>
        <td class="actions-cell">
          <button class="btn btn-small view-contact" data-id="${contact.id}">View</button>
          <button class="btn btn-small btn-danger delete-contact" data-id="${contact.id}">Delete</button>
        </td>
      `;
      
      contactsTbody.appendChild(row);
    });
    
    // Add event listeners to action buttons
    setupContactActionButtons();
  }
  
  // Filter contacts based on status
  function filterContacts(contacts, filterValue) {
    if (filterValue === 'all') {
      renderContacts(contacts);
      return;
    }
    
    const filteredContacts = contacts.filter(contact => 
      (filterValue === 'read' && contact.read) || 
      (filterValue === 'unread' && !contact.read)
    );
    
    renderContacts(filteredContacts);
  }
  
  // Setup contact action buttons
  function setupContactActionButtons() {
    // View contact buttons
    const viewButtons = document.querySelectorAll('.view-contact');
    viewButtons.forEach(button => {
      button.addEventListener('click', function() {
        const contactId = this.getAttribute('data-id');
        openContactModal(contactId);
      });
    });
    
    // Delete contact buttons
    const deleteButtons = document.querySelectorAll('.delete-contact');
    deleteButtons.forEach(button => {
      button.addEventListener('click', function() {
        const contactId = this.getAttribute('data-id');
        deleteContact(contactId);
      });
    });
  }
  
  // Open contact details modal
  function openContactModal(contactId) {
    const modal = document.getElementById('contact-modal');
    const modalTitle = document.getElementById('contact-modal-title');
    const modalBody = document.getElementById('contact-modal-body');
    const deleteBtn = document.getElementById('contact-delete-btn');
    const markReadBtn = document.getElementById('contact-mark-read-btn');
    
    if (!modal || !modalTitle || !modalBody) {
      console.warn('Contact modal elements not found');
      return;
    }
    
    // Find contact in the table
    const contactRow = document.querySelector(`tr[data-id="${contactId}"]`);
    if (!contactRow) {
      console.warn('Contact row not found for ID:', contactId);
      return;
    }
    
    // Extract contact details from the row
    const name = contactRow.cells[1].textContent;
    const email = contactRow.cells[2].textContent;
    const subject = contactRow.cells[3].textContent;
    const date = contactRow.cells[4].textContent;
    const isRead = contactRow.cells[5].querySelector('.contact-status').classList.contains('read');
    
    // Update modal title
    modalTitle.textContent = `Contact: ${subject}`;
    
    // Set contact ID for action buttons
    modal.dataset.contactId = contactId;
    
    // Get sample contacts to find the message
    const sampleContacts = getSampleContacts();
    const contactData = sampleContacts.find(c => c.id == contactId) || {};
    
    // Get message content
    const messageContent = contactData.message || 
      "This is a sample message content for the contact submission. In a real application, this would be fetched from the API based on the contact ID.";
    
    // Build modal content
    modalBody.innerHTML = `
      <div class="contact-details">
        <div class="contact-header">
          <div class="contact-info">
            <div class="contact-name">${name}</div>
            <div class="contact-email">${email}</div>
          </div>
          <div class="contact-date">${date}</div>
        </div>
        <div class="contact-subject">${subject}</div>
        <div class="contact-message">${messageContent}</div>
      </div>
    `;
    
    // Update Mark as Read button
    if (markReadBtn) {
      if (isRead) {
        markReadBtn.textContent = 'Mark as Unread';
      } else {
        markReadBtn.textContent = 'Mark as Read';
      }
      
      markReadBtn.dataset.isRead = isRead ? 'true' : 'false';
    }
    
    // Show modal
    modal.classList.add('active');
    
    // Mark as read in a real app
    if (!isRead) {
      markContactAsRead(contactId);
    }
  }
  
  // Mark contact as read
  async function markContactAsRead(contactId, toggle = false) {
    try {
      const contactRow = document.querySelector(`tr[data-id="${contactId}"]`);
      if (!contactRow) return;
      
      const statusCell = contactRow.cells[5].querySelector('.contact-status');
      const markReadBtn = document.getElementById('contact-mark-read-btn');
      const isCurrentlyRead = statusCell.classList.contains('read');
      
      // If toggling, reverse the current state
      const newReadStatus = toggle ? !isCurrentlyRead : true;
      
      // Get token
      const token = Auth.getToken();
      let apiSuccess = false;
      
      // Try API call if token exists
      if (token) {
        try {
          const response = await fetch(`/contacts/${contactId}/read`, {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ read: newReadStatus })
          });
          
          if (response.ok) {
            apiSuccess = true;
          }
        } catch (apiError) {
          console.warn('Update contact read status API failed:', apiError);
        }
      }
      
      // Update UI (even if API fails for demo)
      if (statusCell) {
        statusCell.textContent = newReadStatus ? 'Read' : 'Unread';
        statusCell.className = `contact-status ${newReadStatus ? 'read' : 'unread'}`;
      }
      
      // Update button text
      if (markReadBtn) {
        markReadBtn.textContent = newReadStatus ? 'Mark as Unread' : 'Mark as Read';
        markReadBtn.dataset.isRead = newReadStatus ? 'true' : 'false';
      }
      
      // Update unread count in stats
      updateUnreadCount();
      
      if (!apiSuccess) {
        console.log('Contact read status updated in UI only (demo mode)');
      }
      
    } catch (error) {
      console.error('Error updating contact status:', error);
    }
  }
  
  // Delete contact
  async function deleteContact(contactId) {
    if (!confirm('Are you sure you want to delete this contact submission?')) {
      return;
    }
    
    try {
      // Get token
      const token = Auth.getToken();
      let apiSuccess = false;
      
      // Try API call if token exists
      if (token) {
        try {
          const response = await fetch(`/contacts/${contactId}`, {
            method: 'DELETE',
            headers: {
              'Authorization': `Bearer ${token}`
            }
          });
          
          if (response.ok) {
            apiSuccess = true;
          }
        } catch (apiError) {
          console.warn('Delete contact API failed:', apiError);
        }
      }
      
      // Remove contact row from table
      const contactRow = document.querySelector(`tr[data-id="${contactId}"]`);
      if (contactRow) {
        contactRow.remove();
      }
      
      // Close modal if open
      const modal = document.getElementById('contact-modal');
      if (modal && modal.classList.contains('active') && modal.dataset.contactId === contactId) {
        modal.classList.remove('active');
      }
      
      // Show message
      if (apiSuccess) {
        showMessage(contactsMessage, 'success', 'Contact deleted successfully');
      } else {
        showMessage(contactsMessage, 'warning', 'Contact would be deleted in production environment');
      }
      
      // Update unread count in stats
      updateUnreadCount();
      
    } catch (error) {
      console.error('Error deleting contact:', error);
      showMessage(contactsMessage, 'error', 'Failed to delete contact');
    }
  }
  
  // Set up modal functionality
  function setupContactModal() {
    const modal = document.getElementById('contact-modal');
    const modalClose = document.getElementById('contact-modal-close');
    const closeBtn = document.getElementById('contact-close-btn');
    const deleteBtn = document.getElementById('contact-delete-btn');
    const markReadBtn = document.getElementById('contact-mark-read-btn');
    
    if (!modal) {
      console.warn('Contact modal not found');
      return;
    }
    
    // Close buttons
    if (modalClose) {
      modalClose.addEventListener('click', closeModal);
    }
    
    if (closeBtn) {
      closeBtn.addEventListener('click', closeModal);
    }
    
    // Delete button
    if (deleteBtn) {
      deleteBtn.addEventListener('click', function() {
        const contactId = modal.dataset.contactId;
        if (contactId) {
          deleteContact(contactId);
        }
      });
    }
    
    // Mark as read/unread button
    if (markReadBtn) {
      markReadBtn.addEventListener('click', function() {
        const contactId = modal.dataset.contactId;
        if (contactId) {
          markContactAsRead(contactId, true);
        }
      });
    }
    
    // Close when clicking outside
    window.addEventListener('click', function(event) {
      if (event.target === modal) {
        closeModal();
      }
    });
    
    function closeModal() {
      if (modal) {
        modal.classList.remove('active');
      }
    }
  }
  
  // Update unread count in stats tab
  function updateUnreadCount() {
    const unreadCountElement = document.getElementById('unread-contacts');
    if (!unreadCountElement) return;
    
    const unreadElements = document.querySelectorAll('.contact-status.unread');
    unreadCountElement.textContent = unreadElements.length;
  }
  
  // Initialize contacts
  loadContacts();
  setupContactModal();
}

// Initialize statistics functionality
function initStatistics(Auth) {
  loadStats(Auth);
  
  // Load statistics data
  async function loadStats(Auth) {
    try {
      // Get token
      const token = Auth.getToken();
      let stats = null;
      let apiSuccess = false;
      
      // Try API call if token exists
      if (token) {
        try {
          const response = await fetch('/dashboard/stats', {
            method: 'GET',
            headers: {
              'Authorization': `Bearer ${token}`
            }
          });
          
          if (response.ok) {
            stats = await response.json();
            apiSuccess = true;
          }
        } catch (apiError) {
          console.warn('Stats API failed:', apiError);
        }
      }
      
      // If API failed, use sample data
      if (!apiSuccess) {
        console.log('Using sample stats data');
        stats = getSampleStats();
      }
      
      // Update stat numbers
      updateStatNumbers(stats);
      
      // Initialize charts
      initCharts(stats);
      
    } catch (error) {
      console.error('Error loading statistics:', error);
      
      // For demo, use sample data anyway
      const stats = getSampleStats();
      updateStatNumbers(stats);
      initCharts(stats);
    }
  }
  
  // Get sample statistics for fallback
  function getSampleStats() {
    return {
      users: {
        total: 2534,
        new: 156
      },
      predictions: {
        total: 10289
      },
      contacts: {
        unread: 4
      },
      registrations: {
        // Last 12 months
        data: [45, 68, 92, 103, 120, 135, 148, 160, 172, 188, 210, 156]
      },
      brands: {
        // Top brands by prediction count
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
      }
    };
  }
  
  // Update stat number elements
  function updateStatNumbers(stats) {
    const totalUsers = document.getElementById('total-users');
    const newUsers = document.getElementById('new-users');
    const totalPredictions = document.getElementById('total-predictions');
    const unreadContacts = document.getElementById('unread-contacts');
    
    if (totalUsers) totalUsers.textContent = stats.users.total.toLocaleString();
    if (newUsers) newUsers.textContent = stats.users.new.toLocaleString();
    if (totalPredictions) totalPredictions.textContent = stats.predictions.total.toLocaleString();
    if (unreadContacts) unreadContacts.textContent = stats.contacts.unread.toLocaleString();
  }
  
  // Initialize charts
  function initCharts(stats) {
    // Check if Chart.js is available
    if (typeof Chart === 'undefined') {
      console.warn('Chart.js not loaded');
      return;
    }
    
    // Registrations chart
    const registrationsCtx = document.getElementById('registrations-chart');
    if (registrationsCtx) {
      // Clear any existing chart
      while (registrationsCtx.firstChild) {
        registrationsCtx.removeChild(registrationsCtx.firstChild);
      }
      
      // Create canvas
      const canvas = document.createElement('canvas');
      registrationsCtx.appendChild(canvas);
      
      // Last 12 months labels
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
            data: stats.registrations.data,
            backgroundColor: 'rgba(75, 192, 192, 0.2)',
            borderColor: 'rgba(75, 192, 192, 1)',
            borderWidth: 2,
            tension: 0.4,
            pointBackgroundColor: 'rgba(75, 192, 192, 1)'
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
            }
          }
        }
      });
    }
    
    // Brands chart
    const brandsCtx = document.getElementById('brands-chart');
    if (brandsCtx) {
      // Clear any existing chart
      while (brandsCtx.firstChild) {
        brandsCtx.removeChild(brandsCtx.firstChild);
      }
      
      // Create canvas
      const canvas = document.createElement('canvas');
      brandsCtx.appendChild(canvas);
      
      // Sort brands by prediction count
      const sortedBrands = Object.entries(stats.brands.data)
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
            }
          }
        }
      });
    }
  }
}

// Set up modals
function setupModals() {
  // User delete confirmation modal was set up in initUserManagement
  // Contact modal was set up in initContactSubmissions
}

// Helper to show messages
function showMessage(element, type, text) {
  if (!element) {
    console.warn('Message element not found');
    return;
  }
  
  element.textContent = text;
  element.className = `admin-message ${type}`;
  element.style.display = 'block';
  
  // Auto-hide success messages after 5 seconds
  if (type === 'success') {
    setTimeout(() => {
      element.style.display = 'none';
    }, 5000);
  }
}

// Show error message in all tabs
function showError(message) {
  const messageElements = document.querySelectorAll('.admin-message');
  
  messageElements.forEach(element => {
    element.textContent = message;
    element.className = 'admin-message error';
    element.style.display = 'block';
  });
}