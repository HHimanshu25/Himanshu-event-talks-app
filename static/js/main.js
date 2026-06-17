// -------------------------------------------------------------
// BigQuery Release Notes Explorer - Application Logic
// -------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
    // Application State
    let state = {
        releases: [],
        filteredReleases: [],
        searchQuery: '',
        activeFilter: 'all',
        activeSort: 'newest',
        selectedRelease: null
    };

    // DOM Elements
    const elements = {
        refreshBtn: document.getElementById('refresh-btn'),
        statusText: document.getElementById('status-text'),
        statTotalCount: document.getElementById('stat-total-count'),
        statFeatureCount: document.getElementById('stat-feature-count'),
        statIssueCount: document.getElementById('stat-issue-count'),
        statLastUpdated: document.getElementById('stat-last-updated'),
        
        searchInput: document.getElementById('search-input'),
        searchClearBtn: document.getElementById('search-clear-btn'),
        filterPills: document.querySelectorAll('.pill'),
        sortSelect: document.getElementById('sort-select'),
        statCards: document.querySelectorAll('.stat-card'),
        
        loadingState: document.getElementById('loading-state'),
        emptyState: document.getElementById('empty-state'),
        resetFiltersBtn: document.getElementById('reset-filters-btn'),
        feedItemsList: document.getElementById('feed-items-list'),
        
        // Modal elements
        tweetModal: document.getElementById('tweet-modal'),
        closeModalBtn: document.getElementById('close-modal-btn'),
        cancelTweetBtn: document.getElementById('cancel-tweet-btn'),
        postTweetBtn: document.getElementById('post-tweet-btn'),
        tweetTextarea: document.getElementById('tweet-textarea'),
        charCount: document.getElementById('char-count'),
        charProgressBar: document.getElementById('char-progress-bar'),
        previewCardTitle: document.getElementById('preview-card-title'),
        previewCardDesc: document.getElementById('preview-card-desc'),
        
        toastContainer: document.getElementById('toast-container')
    };

    // Initialize the app
    init();

    function init() {
        fetchReleases();
        setupEventListeners();
    }

    // --- EVENT LISTENERS ---
    function setupEventListeners() {
        // Refresh Button
        elements.refreshBtn.addEventListener('click', () => {
            fetchReleases(true);
        });

        // Search Input
        elements.searchInput.addEventListener('input', (e) => {
            state.searchQuery = e.target.value.toLowerCase().trim();
            elements.searchClearBtn.style.display = state.searchQuery ? 'block' : 'none';
            applyFiltersAndRender();
        });

        // Search Clear Button
        elements.searchClearBtn.addEventListener('click', () => {
            elements.searchInput.value = '';
            state.searchQuery = '';
            elements.searchClearBtn.style.display = 'none';
            applyFiltersAndRender();
            elements.searchInput.focus();
        });

        // Category Pills
        elements.filterPills.forEach(pill => {
            pill.addEventListener('click', () => {
                elements.filterPills.forEach(p => p.classList.remove('active'));
                pill.classList.add('active');
                state.activeFilter = pill.getAttribute('data-filter');
                applyFiltersAndRender();
            });
        });

        // Stat Cards acting as filters
        elements.statCards.forEach(card => {
            const statType = card.getAttribute('data-stat');
            if (statType) {
                card.addEventListener('click', () => {
                    // Find corresponding pill
                    let filterVal = 'all';
                    if (statType === 'feature') filterVal = 'Feature';
                    if (statType === 'issue') filterVal = 'Issue';
                    
                    const targetPill = document.querySelector(`.pill[data-filter="${filterVal}"]`);
                    if (targetPill) {
                        targetPill.click();
                        targetPill.scrollIntoView({ behavior: 'smooth', inline: 'center' });
                    }
                });
            }
        });

        // Reset Filters Button (Empty State)
        elements.resetFiltersBtn.addEventListener('click', () => {
            elements.searchInput.value = '';
            state.searchQuery = '';
            elements.searchClearBtn.style.display = 'none';
            
            const allPill = document.querySelector('.pill[data-filter="all"]');
            if (allPill) allPill.click();
        });

        // Sort Select
        elements.sortSelect.addEventListener('change', (e) => {
            state.activeSort = e.target.value;
            applyFiltersAndRender();
        });

        // Tweet Modal closing
        elements.closeModalBtn.addEventListener('click', hideTweetModal);
        elements.cancelTweetBtn.addEventListener('click', hideTweetModal);
        elements.tweetModal.addEventListener('click', (e) => {
            if (e.target === elements.tweetModal) hideTweetModal();
        });

        // Tweet textarea character checking
        elements.tweetTextarea.addEventListener('input', () => {
            updateTweetCharCounter();
        });

        // Post Tweet Intent Button
        elements.postTweetBtn.addEventListener('click', () => {
            const tweetText = elements.tweetTextarea.value.trim();
            if (!tweetText) return;
            
            if (tweetText.length > 280) {
                showToast('Tweet exceeds the 280 character limit!', 'error');
                return;
            }
            
            const encodedText = encodeURIComponent(tweetText);
            const twitterUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
            window.open(twitterUrl, '_blank', 'noopener,noreferrer');
            hideTweetModal();
            showToast('Opening Twitter / X Web Intent...', 'success');
        });
    }

    // --- DATA FETCHING ---
    function fetchReleases(isManualRefresh = false) {
        setLoadingState(true);
        if (isManualRefresh) {
            elements.refreshBtn.querySelector('.spinner-icon').classList.add('loading');
            elements.statusText.textContent = 'Syncing...';
        }

        fetch('/api/releases')
            .then(res => {
                if (!res.ok) throw new Error('Failed to fetch release notes');
                return res.json();
            })
            .then(data => {
                state.releases = data;
                updateStats(data);
                applyFiltersAndRender();
                
                const now = new Date();
                elements.statLastUpdated.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                
                if (isManualRefresh) {
                    showToast('Successfully synced BigQuery release notes!', 'success');
                }
            })
            .catch(err => {
                console.error(err);
                showToast('Error fetching release notes. Please try again.', 'error');
                if (state.releases.length === 0) {
                    showEmptyState();
                }
            })
            .finally(() => {
                setLoadingState(false);
                elements.refreshBtn.querySelector('.spinner-icon').classList.remove('loading');
                elements.statusText.textContent = 'Live Sync';
            });
    }

    // --- RENDER FUNCTIONS ---
    function setLoadingState(isLoading) {
        if (isLoading) {
            elements.loadingState.style.display = 'flex';
            elements.feedItemsList.style.display = 'none';
            elements.emptyState.style.display = 'none';
        } else {
            elements.loadingState.style.display = 'none';
        }
    }

    function showEmptyState() {
        elements.feedItemsList.style.display = 'none';
        elements.emptyState.style.display = 'flex';
    }

    function updateStats(releases) {
        elements.statTotalCount.textContent = releases.length;
        
        const featureCount = releases.filter(r => r.category.toLowerCase() === 'feature').length;
        const issueCount = releases.filter(r => {
            const cat = r.category.toLowerCase();
            return cat === 'issue' || cat === 'deprecation' || cat === 'bug';
        }).length;
        
        elements.statFeatureCount.textContent = featureCount;
        elements.statIssueCount.textContent = issueCount;
    }

    function applyFiltersAndRender() {
        // 1. Filter by category
        let result = state.releases;
        if (state.activeFilter !== 'all') {
            result = result.filter(r => r.category.toLowerCase() === state.activeFilter.toLowerCase());
        }

        // 2. Filter by Search Query
        if (state.searchQuery) {
            result = result.filter(r => {
                return r.plain_text.toLowerCase().includes(state.searchQuery) ||
                       r.category.toLowerCase().includes(state.searchQuery) ||
                       r.date.toLowerCase().includes(state.searchQuery);
            });
        }

        // 3. Sort
        result = [...result]; // copy
        result.sort((a, b) => {
            // Dates are typically strings like "June 15, 2026"
            // For robust sorting, parsing with Date is best, falling back to lexicographical
            const dateA = new Date(a.date);
            const dateB = new Date(b.date);
            
            if (!isNaN(dateA) && !isNaN(dateB)) {
                return state.activeSort === 'newest' ? dateB - dateA : dateA - dateB;
            }
            return state.activeSort === 'newest' ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
        });

        state.filteredReleases = result;
        renderFeedList();
    }

    function renderFeedList() {
        if (state.filteredReleases.length === 0) {
            showEmptyState();
            return;
        }

        elements.emptyState.style.display = 'none';
        elements.feedItemsList.style.display = 'flex';
        elements.feedItemsList.innerHTML = '';

        state.filteredReleases.forEach(item => {
            const card = createCardElement(item);
            elements.feedItemsList.appendChild(card);
        });
    }

    function createCardElement(item) {
        const card = document.createElement('article');
        card.className = 'release-card';
        card.id = item.id;
        
        // Dynamic border glow styles based on category
        let catClass = 'badge-general';
        let customBorder = 'var(--info)';
        let customGlow = 'var(--info-glow)';
        
        const categoryLower = item.category.toLowerCase();
        if (categoryLower === 'feature') {
            catClass = 'badge-feature';
            customBorder = 'var(--primary)';
            customGlow = 'var(--primary-glow)';
        } else if (categoryLower === 'issue' || categoryLower === 'bug') {
            catClass = 'badge-issue';
            customBorder = 'var(--danger)';
            customGlow = 'var(--danger-glow)';
        } else if (categoryLower === 'deprecation') {
            catClass = 'badge-deprecation';
            customBorder = 'var(--warning)';
            customGlow = 'var(--warning-glow)';
        }

        card.style.setProperty('--border-color', customBorder);
        card.style.setProperty('--glow-color', customGlow);
        card.style.setProperty('--hover-border-color', customBorder);

        card.innerHTML = `
            <div class="card-header-meta">
                <div class="card-meta-left">
                    <span class="badge ${catClass}">${item.category}</span>
                    <div class="date-wrap">
                        <svg class="date-icon" viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
                            <path d="M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-1.99.9-1.99 2L3 20c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V10h14v10zm0-12H5V6h14v2z"/>
                        </svg>
                        <span>${item.date}</span>
                    </div>
                </div>
            </div>
            
            <div class="card-content">
                ${item.description}
            </div>
            
            <div class="card-actions">
                <button class="btn-icon btn-copy" title="Copy docs link to clipboard" data-link="${item.link}">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
                    </svg>
                </button>
                <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="btn-icon btn-docs" title="View in official documentation">
                    <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                        <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                        <polyline points="15 3 21 3 21 9"></polyline>
                        <line x1="10" y1="14" x2="21" y2="3"></line>
                    </svg>
                </a>
                <button class="btn-tweet-card btn-tweet" title="Share update on X (Twitter)">
                    <svg viewBox="0 0 24 24" width="14" height="14">
                        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                    </svg>
                    <span>Tweet</span>
                </button>
            </div>
        `;

        // Event handlers for action buttons
        card.querySelector('.btn-copy').addEventListener('click', (e) => {
            e.stopPropagation();
            const link = e.currentTarget.getAttribute('data-link');
            copyToClipboard(link);
        });

        card.querySelector('.btn-docs').addEventListener('click', (e) => {
            e.stopPropagation();
        });

        card.querySelector('.btn-tweet').addEventListener('click', (e) => {
            e.stopPropagation();
            openTweetModal(item);
        });

        return card;
    }

    // --- CLIPBOARD COPY ---
    function copyToClipboard(text) {
        if (!text) return;
        navigator.clipboard.writeText(text)
            .then(() => {
                showToast('Link copied to clipboard!', 'success');
            })
            .catch(err => {
                console.error(err);
                showToast('Failed to copy link.', 'error');
            });
    }

    // --- TWEET MODAL WORKFLOW ---
    function openTweetModal(item) {
        state.selectedRelease = item;
        
        // Construct standard draft tweet template
        // 1. Text snippet: plain text version of update
        let snippet = item.plain_text;
        
        // Calculate characters already used by template
        // Template: "BigQuery Feature (June 15, 2026): [Snippet]\n\n[URL]\n\n#BigQuery #GoogleCloud"
        const prefix = `BigQuery ${item.category} (${item.date}): `;
        const suffix = `\n\n${item.link}\n\n#BigQuery #GoogleCloud`;
        
        // For character calculations in X:
        // A link always counts as 23 characters. Let's make sure our length calculation is realistic
        // Actual text length budget: 280 total - prefix length - 23 (for link) - newline/hashtag lengths
        const templateStructureLength = prefix.length + 23 + 28; // 28 is for hashtags, newlines
        const availableSnippetLength = 280 - templateStructureLength;
        
        if (snippet.length > availableSnippetLength) {
            snippet = snippet.substring(0, availableSnippetLength - 4) + '...';
        }
        
        const draftTweet = `${prefix}${snippet}${suffix}`;
        
        // Populate modal text
        elements.tweetTextarea.value = draftTweet;
        
        // Update Link Card details in X Mockup
        elements.previewCardTitle.textContent = `${item.date} - BigQuery Release`;
        elements.previewCardDesc.textContent = `${item.category} update: ${item.plain_text.substring(0, 100)}...`;
        
        updateTweetCharCounter();
        
        // Show Modal
        elements.tweetModal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
        elements.tweetTextarea.focus();
        // Place cursor at the start of snippet or at the end
        elements.tweetTextarea.setSelectionRange(0, 0);
    }

    function hideTweetModal() {
        elements.tweetModal.style.display = 'none';
        document.body.style.overflow = '';
        state.selectedRelease = null;
    }

    function updateTweetCharCounter() {
        const text = elements.tweetTextarea.value;
        const rawLength = text.length;
        
        // Twitter rules: URLs count as 23 characters
        // We replace any http/https URL with a 23-char dummy string to count properly
        const urlRegex = /https?:\/\/[^\s]+/g;
        let adjustedText = text.replace(urlRegex, 'a'.repeat(23));
        const adjustedLength = adjustedText.length;
        
        elements.charCount.textContent = `${adjustedLength} / 280`;
        
        // Styling based on length
        const progressRingBar = elements.charProgressBar;
        const progress = Math.min(adjustedLength, 280) / 280;
        
        // SVG dash array size is 2 * PI * r = 2 * 3.14159 * 8 = 50.26
        const strokeDashOffset = 50.26 - (progress * 50.26);
        progressRingBar.style.strokeDashoffset = strokeDashOffset;
        
        if (adjustedLength > 280) {
            elements.charCount.className = 'character-count error';
            progressRingBar.style.stroke = 'var(--danger)';
            elements.postTweetBtn.disabled = true;
            elements.postTweetBtn.style.opacity = '0.5';
            elements.postTweetBtn.style.cursor = 'not-allowed';
        } else if (adjustedLength > 260) {
            elements.charCount.className = 'character-count warning';
            progressRingBar.style.stroke = 'var(--warning)';
            elements.postTweetBtn.disabled = false;
            elements.postTweetBtn.style.opacity = '1';
            elements.postTweetBtn.style.cursor = 'pointer';
        } else {
            elements.charCount.className = 'character-count';
            progressRingBar.style.stroke = 'var(--primary)';
            elements.postTweetBtn.disabled = false;
            elements.postTweetBtn.style.opacity = '1';
            elements.postTweetBtn.style.cursor = 'pointer';
        }
    }

    // --- TOAST NOTIFICATIONS ---
    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast toast-${type}`;
        
        let iconHtml = '';
        if (type === 'success') {
            iconHtml = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>`;
        } else {
            iconHtml = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z"/></svg>`;
        }
        
        toast.innerHTML = `
            ${iconHtml}
            <span>${message}</span>
        `;
        
        elements.toastContainer.appendChild(toast);
        
        // Auto-remove toast
        setTimeout(() => {
            toast.classList.add('toast-fade-out');
            toast.addEventListener('animationend', () => {
                toast.remove();
            });
        }, 3500);
    }
});
