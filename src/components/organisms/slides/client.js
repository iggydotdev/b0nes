// src/components/organisms/slides/organisms.slides.client.js

export const client = (root) => {
    const container = root.querySelector('.slides-container');
    const slides = root.querySelectorAll('.slide');
    const prevBtn = root.querySelector('.slide-btn.prev');
    const nextBtn = root.querySelector('.slide-btn.next');
    const currentIndicator = root.querySelector('.current');
    const currentTitle = root.querySelector('.current-title');
    
    let currentSlide = 0;
    const totalSlides = slides.length;
    
    /**
     * Navigate to a specific slide
     */
    const goToSlide = (index, { scroll = true } = {}) => {
        if (!totalSlides) return;
        // Clamp index between 0 and totalSlides - 1
        currentSlide = Math.max(0, Math.min(index, totalSlides - 1));
        
        // Update active slide
        slides.forEach((slide, i) => {
            if (i === currentSlide) {
                slide.classList.add('active');
                slide.setAttribute('aria-hidden', 'false');
            } else {
                slide.classList.remove('active');
                slide.setAttribute('aria-hidden', 'true');
            }
        });
        
        // Update indicators
        if (currentIndicator) currentIndicator.textContent = currentSlide + 1;
        
        // Update title for screen readers
        const slideTitle = slides[currentSlide]?.getAttribute('aria-label');
        if (currentTitle && slideTitle) {
            currentTitle.textContent = slideTitle.split(':')[1]?.trim() || '';
        }
        
        // Update button states
        updateButtonStates();
        
        // Scroll to top of slide only on explicit navigation
        if (scroll) {
            slides[currentSlide]?.scrollIntoView?.({ behavior: 'smooth' });
        }
    };
    
    /**
     * Update button disabled states
     */
    const updateButtonStates = () => {
        prevBtn.disabled = currentSlide === 0;
        nextBtn.disabled = currentSlide === totalSlides - 1;
    };
    
    /**
     * Navigate to next slide
     */
    const nextSlide = () => {
        if (currentSlide < totalSlides - 1) {
            goToSlide(currentSlide + 1);
        }
    };
    
    /**
     * Navigate to previous slide
     */
    const prevSlide = () => {
        if (currentSlide > 0) {
            goToSlide(currentSlide - 1);
        }
    };
    
    // ============================================
    // Event Listeners
    // ============================================
    
    /**
     * Button click handlers
     */
    const handlePrevClick = (e) => {
        e.preventDefault();
        prevSlide();
    };
    const handleNextClick = (e) => {
        e.preventDefault();
        nextSlide();
    };
    prevBtn?.addEventListener('click', handlePrevClick);
    nextBtn?.addEventListener('click', handleNextClick);
    
    /**
     * Keyboard navigation
     */
    const handleKeyboard = (e) => {
        switch (e.key) {
            case 'ArrowRight':
            case ' ':
            case 'n': // vim-style navigation
                e.preventDefault();
                nextSlide();
                break;
            
            case 'ArrowLeft':
            case 'p': // vim-style navigation
                e.preventDefault();
                prevSlide();
                break;
            
            case 'Home':
                e.preventDefault();
                goToSlide(0);
                break;
            
            case 'End':
                e.preventDefault();
                goToSlide(totalSlides - 1);
                break;
        }
    };
    
    document.addEventListener('keydown', handleKeyboard);
    
    /**
     * Swipe support (mobile)
     */
    let touchStartX = 0;
    let touchEndX = 0;
    
    const handleSwipe = () => {
        if (touchEndX < touchStartX - 50) {
            // Swiped left → next slide
            nextSlide();
        }
        if (touchEndX > touchStartX + 50) {
            // Swiped right → previous slide
            prevSlide();
        }
    };
    
    const handleTouchStart = (e) => {
        touchStartX = e.changedTouches[0].screenX;
    };
    const handleTouchEnd = (e) => {
        touchEndX = e.changedTouches[0].screenX;
        handleSwipe();
    };
    container?.addEventListener('touchstart', handleTouchStart);
    container?.addEventListener('touchend', handleTouchEnd);
    
    // ============================================
    // Presentation Mode (Optional: Fullscreen)
    // ============================================
    
    /**
     * Enter fullscreen presentation mode
     */
    const enterPresentationMode = () => {
        if (root.requestFullscreen) {
            root.requestFullscreen();
        } else if (root.webkitRequestFullscreen) {
            root.webkitRequestFullscreen();
        }
    };
    
    const handleDblClick = () => {
        enterPresentationMode();
    };
    root.addEventListener('dblclick', handleDblClick);
    
    // ============================================
    // Initialization
    // ============================================
    
    // Initialize first slide and button states without scrolling the page on load
    goToSlide(0, { scroll: false });
    
    // ============================================
    // Cleanup Function
    // ============================================
    
    return () => {
        document.removeEventListener('keydown', handleKeyboard);
        container?.removeEventListener('touchstart', handleTouchStart);
        container?.removeEventListener('touchend', handleTouchEnd);
        prevBtn?.removeEventListener('click', handlePrevClick);
        nextBtn?.removeEventListener('click', handleNextClick);
        root.removeEventListener('dblclick', handleDblClick);
    };
};
