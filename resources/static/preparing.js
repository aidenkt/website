document.documentElement.classList.add("preparing");
    // Keep the page usable even if the animation scripts never arrive.
    setTimeout(() => document.documentElement.classList.remove("preparing"), 1800);
