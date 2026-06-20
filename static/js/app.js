// Global Application State
let feedData = null;
let selectedUpdate = null;
let currentSearch = "";
let currentTypeFilter = "all";

// DOM Elements
const btnRefresh = document.getElementById("btn-refresh");
const iconRefresh = btnRefresh.querySelector(".icon-refresh");
const searchInput = document.getElementById("search-input");
const filterBtns = document.querySelectorAll(".filter-btn");
const feedMeta = document.getElementById("feed-meta");
const feedLoading = document.getElementById("feed-loading");
const feedError = document.getElementById("feed-error");
const errorMessage = document.getElementById("error-message");
const btnErrorRetry = document.getElementById("btn-error-retry");
const releaseNotesContainer = document.getElementById("release-notes-container");

// Tweet Composer DOM Elements
const tweetCard = document.getElementById("tweet-card");
const tweetEmptyState = document.getElementById("tweet-empty-state");
const tweetActiveState = document.getElementById("tweet-active-state");
const tweetBadgeType = document.getElementById("tweet-badge-type");
const tweetBadgeDate = document.getElementById("tweet-badge-date");
const tweetTextarea = document.getElementById("tweet-textarea");
const tweetCharCount = document.getElementById("tweet-char-count");
const btnTweet = document.getElementById("btn-tweet");

// Map release note types to badges CSS classes
const BADGE_CLASSES = {
    "feature": "badge-feature",
    "announcement": "badge-announcement",
    "deprecation": "badge-deprecation",
    "deprecated": "badge-deprecation",
    "issue": "badge-issue"
};

// Initial setup
document.addEventListener("DOMContentLoaded", () => {
    fetchReleaseNotes();
    setupEventListeners();
});

function setupEventListeners() {
    // Refresh buttons
    btnRefresh.addEventListener("click", fetchReleaseNotes);
    btnErrorRetry.addEventListener("click", fetchReleaseNotes);

    // Search Input
    searchInput.addEventListener("input", (e) => {
        currentSearch = e.target.value.toLowerCase().strip();
        renderFeed();
    });

    // Custom helper to trim input
    String.prototype.strip = function() {
        return this.trim();
    };

    // Filter Category Tabs
    filterBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            filterBtns.forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            currentTypeFilter = btn.dataset.type.toLowerCase();
            renderFeed();
        });
    });

    // Tweet text area character counter
    tweetTextarea.addEventListener("input", updateTweetCharCount);

    // Post to Twitter button
    btnTweet.addEventListener("click", publishTweet);
}

// Fetch Release Notes API call
async function fetchReleaseNotes() {
    // Set UI to loading state
    setLoadingState(true);
    deselectAll();
    
    try {
        const response = await fetch("/api/release-notes");
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        
        if (data.status === "success") {
            feedData = data;
            // Update last updated metadata text
            const updatedDate = new Date(data.updated).toLocaleDateString(undefined, { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
            });
            feedMeta.textContent = `Feed: ${data.title} • Last updated: ${updatedDate}`;
            
            // Render the items
            renderFeed();
            setLoadingState(false);
        } else {
            throw new Error(data.message || "An unknown error occurred while parsing the feed.");
        }
        
    } catch (error) {
        console.error("Error fetching release notes:", error);
        errorMessage.textContent = error.message;
        setLoadingState(false, true); // Show error state
    }
}

// Manage UI states (Loading, Error, Success)
function setLoadingState(isLoading, isError = false) {
    if (isLoading) {
        // Start spinning refresh icon
        iconRefresh.classList.add("spinning");
        btnRefresh.disabled = true;
        
        // Show loading skeletons, hide feed container and error states
        feedLoading.classList.remove("hidden");
        releaseNotesContainer.classList.add("hidden");
        feedError.classList.add("hidden");
    } else {
        // Stop spinning refresh icon
        iconRefresh.classList.remove("spinning");
        btnRefresh.disabled = false;
        
        feedLoading.classList.add("hidden");
        
        if (isError) {
            feedError.classList.remove("hidden");
            releaseNotesContainer.classList.add("hidden");
            feedMeta.textContent = "Unable to fetch updates.";
        } else {
            feedError.classList.add("hidden");
            releaseNotesContainer.classList.remove("hidden");
        }
    }
}

// Render feed entries based on search terms and category filter
function renderFeed() {
    if (!feedData || !feedData.entries) return;
    
    releaseNotesContainer.innerHTML = "";
    let matchesCount = 0;
    
    // Group updates by date for display grouping
    feedData.entries.forEach(entry => {
        // Filter updates in this entry
        const filteredUpdates = entry.updates.filter(update => {
            const matchesSearch = currentSearch === "" || 
                                  update.text_preview.toLowerCase().includes(currentSearch) ||
                                  update.type.toLowerCase().includes(currentSearch);
                                  
            const matchesType = currentTypeFilter === "all" || 
                                update.type.toLowerCase() === currentTypeFilter;
                                
            return matchesSearch && matchesType;
        });
        
        if (filteredUpdates.length > 0) {
            matchesCount += filteredUpdates.length;
            
            // Create release day section
            const dayGroup = document.createElement("div");
            dayGroup.className = "release-day-group";
            
            // Divider header with date
            const dateDivider = document.createElement("div");
            dateDivider.className = "date-divider";
            dateDivider.innerHTML = `
                <h2>${entry.date}</h2>
                <div class="date-divider-line"></div>
            `;
            dayGroup.appendChild(dateDivider);
            
            // Inject cards for each filtered update in this day
            filteredUpdates.forEach(update => {
                const card = createUpdateCard(entry.date, entry.link, update);
                dayGroup.appendChild(card);
            });
            
            releaseNotesContainer.appendChild(dayGroup);
        }
    });
    
    // No results fallback
    if (matchesCount === 0) {
        releaseNotesContainer.innerHTML = `
            <div class="no-results">
                <svg class="no-results-icon" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <h3>No updates match your filters</h3>
                <p>Try adjusting your search keywords or choosing another category.</p>
            </div>
        `;
    }
}

// Generate the HTML card representing a single update
function createUpdateCard(date, link, update) {
    const card = document.createElement("article");
    
    // Determine card selection state
    const isSelected = selectedUpdate && 
                       selectedUpdate.date === date && 
                       selectedUpdate.type === update.type && 
                       selectedUpdate.text_preview === update.text_preview;
                       
    card.className = `update-card ${isSelected ? 'selected' : ''}`;
    
    // Normalize type for badge styling
    const badgeStyleClass = BADGE_CLASSES[update.type.toLowerCase()] || "badge-default";
    
    card.innerHTML = `
        <div class="card-header">
            <span class="badge ${badgeStyleClass}">${update.type}</span>
            <a href="${link}" target="_blank" rel="noopener noreferrer" class="card-link-icon" title="View Official Docs" onclick="event.stopPropagation();">
                <svg width="18" height="18" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                </svg>
            </a>
        </div>
        <div class="card-content">
            ${update.content_html}
        </div>
        <div class="card-actions">
            <button class="btn-card-tweet" aria-label="Compose tweet for this update">
                <svg viewBox="0 0 24 24" fill="currentColor">
                    <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                </svg>
                <span>Draft Tweet</span>
            </button>
        </div>
    `;
    
    // Add Click listener to select the update card
    card.addEventListener("click", () => {
        selectUpdate(date, link, update, card);
    });
    
    // Inline Draft Tweet click
    const tweetBtn = card.querySelector(".btn-card-tweet");
    tweetBtn.addEventListener("click", (e) => {
        e.stopPropagation(); // Prevent duplicate calls
        selectUpdate(date, link, update, card);
        // Scroll composer into view on mobile screens
        if (window.innerWidth <= 1024) {
            tweetCard.scrollIntoView({ behavior: 'smooth' });
        }
    });

    return card;
}

// Select an update card and update the Composer Panel
function selectUpdate(date, link, update, cardElement) {
    // Check if clicking same element to toggle/deselect
    const isAlreadySelected = selectedUpdate && 
                              selectedUpdate.date === date && 
                              selectedUpdate.type === update.type && 
                              selectedUpdate.text_preview === update.text_preview;
                              
    if (isAlreadySelected) {
        deselectAll();
        return;
    }
    
    // Clear other selections
    document.querySelectorAll(".update-card").forEach(c => c.classList.remove("selected"));
    
    // Select this card
    cardElement.classList.add("selected");
    
    selectedUpdate = {
        date: date,
        link: link,
        type: update.type,
        text_preview: update.text_preview
    };
    
    // Update Composer Interface
    tweetBadgeType.textContent = update.type;
    // Clear any previous badge classes
    tweetBadgeType.className = "badge"; 
    const badgeStyleClass = BADGE_CLASSES[update.type.toLowerCase()] || "badge-default";
    tweetBadgeType.classList.add(badgeStyleClass);
    
    tweetBadgeDate.textContent = date;
    
    // Construct default draft message (max 280 chars)
    // Format: 📢 BQ [Type] (Date): Description... Link
    // Shorten preview text to fit within limits
    const prefix = `📢 BQ [${update.type}] (${date}): `;
    const suffix = `\n\nRead more: ${link}`;
    const urlLengthLimit = 23; // Twitter URL default count
    
    const availableLength = 280 - prefix.length - (urlLengthLimit + 2); // 2 is newline chars
    let trimmedPreview = update.text_preview;
    
    if (trimmedPreview.length > availableLength) {
        trimmedPreview = trimmedPreview.substring(0, availableLength - 3) + "...";
    }
    
    tweetTextarea.value = `${prefix}${trimmedPreview}${suffix}`;
    
    // Show active compose state
    tweetEmptyState.classList.add("hidden");
    tweetActiveState.classList.remove("hidden");
    
    updateTweetCharCount();
}

// Deselect and clear composer panel
function deselectAll() {
    selectedUpdate = null;
    document.querySelectorAll(".update-card").forEach(c => c.classList.remove("selected"));
    
    tweetEmptyState.classList.remove("hidden");
    tweetActiveState.classList.add("hidden");
    tweetTextarea.value = "";
}

// Update Tweet length character counter
function updateTweetCharCount() {
    const text = tweetTextarea.value;
    
    // Twitter handles links dynamically, counting any URL as 23 characters.
    // Let's implement a quick parser to reflect this accurately.
    const urlRegex = /https?:\/\/[^\s]+/g;
    let computedLength = text.replace(urlRegex, "x".repeat(23)).length;
    
    tweetCharCount.textContent = `${computedLength} / 280`;
    
    if (computedLength > 280) {
        tweetCharCount.style.color = "#f43f5e"; // red
        btnTweet.disabled = true;
        btnTweet.style.opacity = "0.5";
    } else {
        tweetCharCount.style.color = "var(--text-muted)";
        btnTweet.disabled = false;
        btnTweet.style.opacity = "1";
    }
}

// Trigger browser tab redirection for Twitter Web Intent
function publishTweet() {
    if (!tweetTextarea.value) return;
    
    const tweetText = encodeURIComponent(tweetTextarea.value);
    const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${tweetText}`;
    
    window.open(twitterIntentUrl, "_blank", "noopener,noreferrer");
}
