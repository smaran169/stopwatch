/* ==========================================================================
   AURA STOPWATCH CORE LOGIC (app.js)
   High-precision stopwatch implementation with requestAnimationFrame,
   lap management, state persistence, theme support, and export tools.
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {
  // --- State Variables ---
  let state = 'idle'; // 'idle' | 'running' | 'paused'
  let startTime = 0; // Absolute time when timer started (relative to performance.now())
  let elapsedTime = 0; // Total accumulated milliseconds
  let animationFrameId = null;

  // Laps structure: { lapNum: number, lapTime: number, overallTime: number }
  let laps = [];
  let currentLapStartTime = 0; // Cumulative time when the current lap started

  // Audio preference (retrieved from localStorage or default to true)
  let soundEnabled = true;

  // --- DOM Elements ---
  const displayHours = document.getElementById('displayHours');
  const displayMinutes = document.getElementById('displayMinutes');
  const displaySeconds = document.getElementById('displaySeconds');
  const displayMs = document.getElementById('displayMs');
  const timerLabel = document.getElementById('timerLabel');
  const timerSubtitle = document.getElementById('timerSubtitle');
  const progressRing = document.getElementById('progressRing');

  // Controls
  const startBtn = document.getElementById('startBtn');
  const startBtnText = document.getElementById('startBtnText');
  const lapBtn = document.getElementById('lapBtn');
  const resetBtn = document.getElementById('resetBtn');
  
  // Icon Buttons & Controls
  const themeToggle = document.getElementById('themeToggle');
  const soundToggle = document.getElementById('soundToggle');
  const iconSoundOn = soundToggle.querySelector('.icon-sound-on');
  const iconSoundOff = soundToggle.querySelector('.icon-sound-off');
  const iconMoon = themeToggle.querySelector('.icon-moon');
  const iconSun = themeToggle.querySelector('.icon-sun');

  // Laps & Stats
  const lapListBody = document.getElementById('lapListBody');
  const copyLapsBtn = document.getElementById('copyLapsBtn');
  const exportCsvBtn = document.getElementById('exportCsvBtn');
  const fastestLapVal = document.getElementById('fastestLapVal');
  const slowestLapVal = document.getElementById('slowestLapVal');
  const avgLapVal = document.getElementById('avgLapVal');

  // Circular progress calculations
  // Radius of the circle is 125, circumference = 2 * Math.PI * 125 = 785.398 (785.4)
  // Or if on mobile it's 105, circumference = 2 * Math.PI * 105 = 659.734 (659.7)
  let ringCircumference = 785.4;

  /**
   * Recalculates progress ring variables based on viewport/radius
   */
  function updateRingCircumference() {
    const r = parseFloat(window.getComputedStyle(progressRing).getPropertyValue('r'));
    ringCircumference = 2 * Math.PI * r;
    progressRing.style.strokeDasharray = ringCircumference;
    
    // Refresh offset if idle/not running
    if (state === 'idle') {
      progressRing.style.strokeDashoffset = ringCircumference;
    } else {
      updateVisuals(elapsedTime);
    }
  }

  // --- Initial Configuration ---
  setupTheme();
  setupAudioToggle();
  loadStateFromLocalStorage();
  updateRingCircumference();
  window.addEventListener('resize', updateRingCircumference);

  // --- Event Listeners ---
  startBtn.addEventListener('click', handleStartPause);
  lapBtn.addEventListener('click', handleLap);
  resetBtn.addEventListener('click', handleReset);
  copyLapsBtn.addEventListener('click', copyLapsToClipboard);
  exportCsvBtn.addEventListener('click', exportLapsToCsv);
  themeToggle.addEventListener('click', toggleTheme);
  soundToggle.addEventListener('click', toggleSound);

  // Keyboard Shortcuts
  document.addEventListener('keydown', (e) => {
    // Check if user is typing in an input (not applicable here, but good practice)
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    if (e.key === ' ' || e.code === 'Space') {
      e.preventDefault(); // Prevent scrolling page down
      handleStartPause();
    } else if (e.key === 'l' || e.key === 'L') {
      if (!lapBtn.disabled) handleLap();
    } else if (e.key === 'r' || e.key === 'R') {
      if (!resetBtn.disabled) handleReset();
    }
  });

  // --- Timer Operations ---

  /**
   * High-accuracy tick loop powered by requestAnimationFrame
   */
  function tick(timestamp) {
    if (state !== 'running') return;

    const currentAbsoluteTime = performance.now();
    const delta = currentAbsoluteTime - startTime;
    const currentElapsedTime = elapsedTime + delta;

    updateDigits(currentElapsedTime);
    updateVisuals(currentElapsedTime);

    animationFrameId = requestAnimationFrame(tick);
  }

  function handleStartPause() {
    if (state === 'idle' || state === 'paused') {
      // Transition to RUNNING
      state = 'running';
      startTime = performance.now();
      
      // Update buttons
      startBtnText.textContent = 'Pause';
      startBtn.classList.remove('pulse-active');
      startBtn.querySelector('.icon-play').classList.add('hidden');
      startBtn.querySelector('.icon-pause').classList.remove('hidden');
      
      lapBtn.disabled = false;
      resetBtn.disabled = false;
      timerLabel.textContent = 'RUNNING';
      timerLabel.style.color = 'var(--primary-color)';

      // Trigger audio click
      window.stopwatchAudio.play('start');

      // Kickoff animation frame
      animationFrameId = requestAnimationFrame(tick);
    } else if (state === 'running') {
      // Transition to PAUSED
      state = 'paused';
      
      // Accumulate elapsed time
      const currentAbsoluteTime = performance.now();
      elapsedTime += (currentAbsoluteTime - startTime);
      
      // Cancel frame
      if (animationFrameId) {
        cancelAnimationFrame(animationFrameId);
      }

      // Update buttons
      startBtnText.textContent = 'Resume';
      startBtn.classList.add('pulse-active');
      startBtn.querySelector('.icon-pause').classList.add('hidden');
      startBtn.querySelector('.icon-play').classList.remove('hidden');
      
      timerLabel.textContent = 'PAUSED';
      timerLabel.style.color = 'var(--text-muted)';

      // Trigger audio click
      window.stopwatchAudio.play('pause');
      
      // Update UI snapshot
      updateDigits(elapsedTime);
      updateVisuals(elapsedTime);
    }

    saveStateToLocalStorage();
  }

  function handleLap() {
    if (state !== 'running' && state !== 'paused') return;

    // Calculate current running total
    let currentTotal = elapsedTime;
    if (state === 'running') {
      currentTotal += (performance.now() - startTime);
    }

    // Lap duration is current running total minus cumulative time of previous laps
    const lapTime = currentTotal - currentLapStartTime;
    currentLapStartTime = currentTotal;

    const lapNum = laps.length + 1;
    const lapObj = {
      lapNum,
      lapTime,
      overallTime: currentTotal
    };

    laps.unshift(lapObj); // Insert at beginning to show newest laps first
    
    // Play sound
    window.stopwatchAudio.play('lap');

    // Update UI elements
    renderLaps();
    updateStatistics();
    timerSubtitle.textContent = `LAPS: ${laps.length}`;

    // Enable exports
    copyLapsBtn.disabled = false;
    exportCsvBtn.disabled = false;

    saveStateToLocalStorage();
  }

  function handleReset() {
    // Transition to IDLE
    state = 'idle';
    
    if (animationFrameId) {
      cancelAnimationFrame(animationFrameId);
    }

    // Reset numeric values
    elapsedTime = 0;
    startTime = 0;
    currentLapStartTime = 0;
    laps = [];

    // Play sound
    window.stopwatchAudio.play('reset');

    // UI Buttons Reset
    startBtnText.textContent = 'Start';
    startBtn.classList.add('pulse-active');
    startBtn.querySelector('.icon-pause').classList.add('hidden');
    startBtn.querySelector('.icon-play').classList.remove('hidden');

    lapBtn.disabled = true;
    resetBtn.disabled = true;
    copyLapsBtn.disabled = true;
    exportCsvBtn.disabled = true;

    timerLabel.textContent = 'READY';
    timerLabel.style.color = 'var(--text-muted)';
    timerSubtitle.textContent = 'LAPS: 0';

    // Clear stats UI
    fastestLapVal.textContent = '--:--.--';
    slowestLapVal.textContent = '--:--.--';
    avgLapVal.textContent = '--:--.--';

    // Reset Display
    updateDigits(0);
    
    // Reset Progress Ring
    progressRing.style.strokeDashoffset = ringCircumference;

    // Clear laps container
    renderLaps();

    // Clear storage
    localStorage.removeItem('aura_stopwatch_state');
  }

  // --- UI Rendering Helpers ---

  /**
   * Translates total milliseconds into text digits
   */
  function updateDigits(msTime) {
    const formatted = formatTime(msTime);
    displayHours.textContent = formatted.hours;
    displayMinutes.textContent = formatted.minutes;
    displaySeconds.textContent = formatted.seconds;
    displayMs.textContent = formatted.ms;
  }

  /**
   * Translates time into progress visual sweeps
   */
  function updateVisuals(msTime) {
    // Let's draw the progress ring based on the current minute (loops every 60s)
    const secondsInMinute = (msTime % 60000) / 1000;
    const progressPercent = secondsInMinute / 60;
    
    // Map to dash offset
    const offset = ringCircumference - (progressPercent * ringCircumference);
    progressRing.style.strokeDashoffset = offset;
  }

  /**
   * Helper to format milliseconds to hours:minutes:seconds.ms object
   */
  function formatTime(totalMs) {
    let temp = totalMs;
    
    const ms = Math.floor(temp % 1000);
    temp = Math.floor(temp / 1000);
    
    const seconds = temp % 60;
    temp = Math.floor(temp / 60);
    
    const minutes = temp % 60;
    const hours = Math.floor(temp / 60);

    return {
      hours: String(hours).padStart(2, '0'),
      minutes: String(minutes).padStart(2, '0'),
      seconds: String(seconds).padStart(2, '0'),
      ms: String(ms).padStart(3, '0')
    };
  }

  /**
   * Simpler short formatter for table and stats (minutes:seconds.two-digit-ms)
   */
  function formatTimeShort(totalMs) {
    const formatted = formatTime(totalMs);
    const msTwoDigit = formatted.ms.substring(0, 2);
    
    if (parseInt(formatted.hours) > 0) {
      return `${formatted.hours}:${formatted.minutes}:${formatted.seconds}.${msTwoDigit}`;
    }
    return `${formatted.minutes}:${formatted.seconds}.${msTwoDigit}`;
  }

  /**
   * Renders the laps table body
   */
  function renderLaps() {
    if (laps.length === 0) {
      lapListBody.innerHTML = `
        <tr class="empty-state-row">
          <td colspan="3" class="empty-state">
            <div class="empty-state-container">
              <svg class="empty-icon" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                <circle cx="12" cy="12" r="10"></circle>
                <polyline points="12 6 12 12 16 14"></polyline>
              </svg>
              <p>No laps recorded yet. Start the stopwatch and record laps to view statistics.</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    // Determine fastest and slowest lap ID for coloring (only when we have at least 2 laps)
    let minLapId = -1;
    let maxLapId = -1;
    
    if (laps.length >= 2) {
      let minVal = Infinity;
      let maxVal = -Infinity;
      
      laps.forEach(lap => {
        if (lap.lapTime < minVal) {
          minVal = lap.lapTime;
          minLapId = lap.lapNum;
        }
        if (lap.lapTime > maxVal) {
          maxVal = lap.lapTime;
          maxLapId = lap.lapNum;
        }
      });
    }

    let html = '';
    laps.forEach(lap => {
      let rowClass = 'lap-row';
      if (lap.lapNum === minLapId) rowClass += ' fastest-lap-row';
      if (lap.lapNum === maxLapId) rowClass += ' slowest-lap-row';

      html += `
        <tr class="${rowClass}">
          <td class="lap-num">Lap ${lap.lapNum}</td>
          <td class="lap-duration">${formatTimeShort(lap.lapTime)}</td>
          <td class="lap-overall">${formatTimeShort(lap.overallTime)}</td>
        </tr>
      `;
    });

    lapListBody.innerHTML = html;
  }

  /**
   * Calculates and updates the Stats Cards
   */
  function updateStatistics() {
    if (laps.length === 0) return;

    let total = 0;
    let min = Infinity;
    let max = -Infinity;

    laps.forEach(lap => {
      total += lap.lapTime;
      if (lap.lapTime < min) min = lap.lapTime;
      if (lap.lapTime > max) max = lap.lapTime;
    });

    const average = total / laps.length;

    fastestLapVal.textContent = formatTimeShort(min);
    slowestLapVal.textContent = formatTimeShort(max);
    avgLapVal.textContent = formatTimeShort(average);
  }

  // --- Export and Copy Functions ---

  function copyLapsToClipboard() {
    if (laps.length === 0) return;

    let text = "Lap,Lap Time,Cumulative Time\n";
    laps.slice().reverse().forEach(lap => {
      text += `Lap ${lap.lapNum},${formatTimeShort(lap.lapTime)},${formatTimeShort(lap.overallTime)}\n`;
    });

    navigator.clipboard.writeText(text)
      .then(() => {
        // Simple visual feedback on copy button
        const originalText = copyLapsBtn.innerHTML;
        copyLapsBtn.innerHTML = `
          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="var(--green-main)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
          <span style="color: var(--green-main)">Copied!</span>
        `;
        copyLapsBtn.disabled = true;

        setTimeout(() => {
          copyLapsBtn.innerHTML = originalText;
          copyLapsBtn.disabled = false;
        }, 1500);
      })
      .catch(err => {
        console.error('Failed to copy text: ', err);
      });
  }

  function exportLapsToCsv() {
    if (laps.length === 0) return;

    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Lap,Lap Duration (ms),Lap Duration (Formatted),Overall Elapsed (ms),Overall Elapsed (Formatted)\n";

    // Export in chronlogical order (oldest to newest)
    laps.slice().reverse().forEach(lap => {
      csvContent += `${lap.lapNum},${lap.lapTime},${formatTimeShort(lap.lapTime)},${lap.overallTime},${formatTimeShort(lap.overallTime)}\n`;
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    
    const dateStr = new Date().toISOString().slice(0,10);
    link.setAttribute("download", `aura_stopwatch_export_${dateStr}.csv`);
    document.body.appendChild(link); // Required for FF
    
    link.click();
    document.body.removeChild(link);
  }

  // --- Settings & Persistence ---

  function saveStateToLocalStorage() {
    const savedState = {
      state,
      elapsedTime,
      laps,
      currentLapStartTime,
      soundEnabled,
      // If running, save timestamp to compute browser-tab-closed background ticking duration!
      lastUpdated: state === 'running' ? Date.now() : null
    };
    localStorage.setItem('aura_stopwatch_state', JSON.stringify(savedState));
  }

  function loadStateFromLocalStorage() {
    const raw = localStorage.getItem('aura_stopwatch_state');
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw);
      
      // Load preference first
      soundEnabled = parsed.soundEnabled !== undefined ? parsed.soundEnabled : true;
      window.stopwatchAudio.toggle(soundEnabled);
      updateAudioToggleIcon();

      // Read stopwatch values
      elapsedTime = parsed.elapsedTime || 0;
      laps = parsed.laps || [];
      currentLapStartTime = parsed.currentLapStartTime || 0;
      
      if (parsed.state === 'running' && parsed.lastUpdated) {
        // The page was closed or refreshed while running!
        // We calculate how much time passed in the background:
        const elapsedBackground = Date.now() - parsed.lastUpdated;
        elapsedTime += elapsedBackground;
        currentLapStartTime += elapsedBackground;

        // Transition back to running state
        state = 'running';
        startTime = performance.now();
        
        startBtnText.textContent = 'Pause';
        startBtn.classList.remove('pulse-active');
        startBtn.querySelector('.icon-play').classList.add('hidden');
        startBtn.querySelector('.icon-pause').classList.remove('hidden');
        
        lapBtn.disabled = false;
        resetBtn.disabled = false;
        timerLabel.textContent = 'RUNNING';
        timerLabel.style.color = 'var(--primary-color)';

        // Resume requestAnimationFrame loop
        animationFrameId = requestAnimationFrame(tick);
      } else if (parsed.state === 'paused') {
        state = 'paused';
        startBtnText.textContent = 'Resume';
        startBtn.classList.add('pulse-active');
        startBtn.querySelector('.icon-pause').classList.add('hidden');
        startBtn.querySelector('.icon-play').classList.remove('hidden');
        
        lapBtn.disabled = false;
        resetBtn.disabled = false;
        timerLabel.textContent = 'PAUSED';
        timerLabel.style.color = 'var(--text-muted)';
      }

      // Sync UI states if we loaded saved data
      if (laps.length > 0) {
        renderLaps();
        updateStatistics();
        timerSubtitle.textContent = `LAPS: ${laps.length}`;
        copyLapsBtn.disabled = false;
        exportCsvBtn.disabled = false;
      }
      
      updateDigits(elapsedTime);
      updateVisuals(elapsedTime);

    } catch (e) {
      console.error('Failed to parse saved stopwatch state', e);
      localStorage.removeItem('aura_stopwatch_state');
    }
  }

  // --- Themes & Sound Controls ---

  function setupTheme() {
    const savedTheme = localStorage.getItem('aura_theme') || 'dark';
    document.documentElement.setAttribute('data-theme', savedTheme);
    updateThemeIcons(savedTheme);
  }

  function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    document.documentElement.setAttribute('data-theme', newTheme);
    localStorage.setItem('aura_theme', newTheme);
    
    updateThemeIcons(newTheme);
    
    // Play light click sound
    window.stopwatchAudio.play('lap');
  }

  function updateThemeIcons(theme) {
    if (theme === 'dark') {
      iconMoon.classList.add('hidden');
      iconSun.classList.remove('hidden');
    } else {
      iconSun.classList.add('hidden');
      iconMoon.classList.remove('hidden');
    }
  }

  function setupAudioToggle() {
    updateAudioToggleIcon();
  }

  function toggleSound() {
    soundEnabled = !soundEnabled;
    window.stopwatchAudio.toggle(soundEnabled);
    updateAudioToggleIcon();
    
    // If user turned it ON, give them a subtle test click confirmation
    if (soundEnabled) {
      window.stopwatchAudio.play('start');
    }

    saveStateToLocalStorage();
  }

  function updateAudioToggleIcon() {
    if (soundEnabled) {
      iconSoundOff.classList.add('hidden');
      iconSoundOn.classList.remove('hidden');
    } else {
      iconSoundOn.classList.add('hidden');
      iconSoundOff.classList.remove('hidden');
    }
  }

});
