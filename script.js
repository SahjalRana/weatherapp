// =============================================
//  Weatherscope — script.js  (Backend Logic)
// =============================================

const API_KEY = "24977bd138fc6793f124ca8881f1b41a";
const BASE    = "https://api.openweathermap.org/data/2.5";

// ── City clock interval reference ──────────────────────────────────────────
let clockInterval = null;

// ── Theme Toggle ───────────────────────────────────────────────────────────
document.getElementById("themeToggle").addEventListener("click", function () {
  document.body.classList.toggle("dark-mode");
  this.textContent = document.body.classList.contains("dark-mode")
    ? "☀️ Light"
    : "🌙 Dark";
});

// ── Allow Enter key to trigger search ─────────────────────────────────────
document.getElementById("cityInput").addEventListener("keydown", function (e) {
  if (e.key === "Enter") getWeather();
});

// ── Main weather fetch ─────────────────────────────────────────────────────
function getWeather() {
  const city = document.getElementById("cityInput").value.trim();
  if (!city) {
    showError("Please enter a city name.");
    return;
  }
  fetchWeatherByCity(city);
}

// ── Quick city shortcut ────────────────────────────────────────────────────
function quickCity(city) {
  document.getElementById("cityInput").value = city;
  fetchWeatherByCity(city);
}

// ── Geolocation ────────────────────────────────────────────────────────────
function getMyLocation() {
  if (!navigator.geolocation) {
    showError("Geolocation is not supported by your browser.");
    return;
  }
  showLoading();
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const { latitude, longitude } = pos.coords;
      fetchWeatherByCoords(latitude, longitude);
    },
    () => showError("Unable to retrieve your location.")
  );
}

// ── Fetch by city name ─────────────────────────────────────────────────────
function fetchWeatherByCity(city) {
  showLoading();
  fetch(`${BASE}/weather?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`)
    .then(handleResponse)
    .then(data => {
      renderWeather(data);
      getForecast(city);
    })
    .catch(err => showError(err.message));
}

// ── Fetch by coordinates ───────────────────────────────────────────────────
function fetchWeatherByCoords(lat, lon) {
  fetch(`${BASE}/weather?lat=${lat}&lon=${lon}&appid=${API_KEY}&units=metric`)
    .then(handleResponse)
    .then(data => {
      renderWeather(data);
      getForecast(data.name);
    })
    .catch(err => showError(err.message));
}

// ── Response handler ───────────────────────────────────────────────────────
function handleResponse(res) {
  return res.json().then(data => {
    if (data.cod === "404" || data.cod === 404) {
      throw new Error("City not found. Please check the spelling.");
    }
    if (data.cod !== 200 && data.cod !== "200") {
      throw new Error(data.message || "Something went wrong.");
    }
    return data;
  });
}

// ── Render current weather ─────────────────────────────────────────────────
function renderWeather(data) {
  const { main, weather, wind, sys, name, timezone } = data;
  const icon    = weather[0].icon;
  const desc    = weather[0].description;
  const wMain   = weather[0].main;

  // Dynamic background
  applyBackground(wMain);

  // Weather result card
  const resultEl = document.getElementById("weatherResult");
  resultEl.classList.remove("hidden");
  resultEl.innerHTML = `
    <div class="weather-card">
      <div class="wc-header">
        <div>
          <h2 class="wc-city">${name}, ${sys.country}</h2>
          <p class="wc-desc">${capitalise(desc)}</p>
        </div>
        <img class="wc-icon" src="https://openweathermap.org/img/wn/${icon}@2x.png" alt="${desc}"/>
      </div>
      <div class="wc-temp">${Math.round(main.temp)}°C</div>
      <div class="wc-details">
        <span>🌡️ Feels like ${Math.round(main.feels_like)}°C</span>
        <span>💧 ${main.humidity}% Humidity</span>
        <span>🌬️ ${wind.speed} m/s Wind</span>
        <span>👁️ ${data.visibility ? (data.visibility / 1000).toFixed(1) + ' km' : 'N/A'}</span>
        <span>🔼 ${Math.round(main.temp_max)}° / 🔽 ${Math.round(main.temp_min)}°</span>
        <span>📊 ${main.pressure} hPa</span>
      </div>
    </div>
  `;

  // Timing card
  const timingCard = document.getElementById("timingCard");
  timingCard.classList.remove("hidden");
  document.getElementById("sunTime").textContent  = formatTime(sys.sunrise);
  document.getElementById("rainTime").textContent = formatTime(sys.sunset);

  // City clock
  startCityClock(timezone);

  // Info row
  const infoRow = document.getElementById("infoRow");
  infoRow.classList.remove("hidden");
  document.getElementById("humidityVal").textContent = main.humidity + "%";
  document.getElementById("windVal").textContent     = wind.speed;

  // UV Index — fetch from One Call API (lat/lon)
  fetchUV(data.coord.lat, data.coord.lon);
}

// ── Fetch UV Index ─────────────────────────────────────────────────────────
function fetchUV(lat, lon) {
  fetch(`${BASE}/uvi?lat=${lat}&lon=${lon}&appid=${API_KEY}`)
    .then(r => r.json())
    .then(d => {
      const uv = d.value ?? "--";
      document.getElementById("uvIndex").textContent = uv;
      document.getElementById("uvLabel").textContent = uvLabel(uv);
    })
    .catch(() => {
      document.getElementById("uvIndex").textContent = "--";
    });
}

function uvLabel(uv) {
  if (uv === "--") return "";
  if (uv <= 2) return "Low";
  if (uv <= 5) return "Moderate";
  if (uv <= 7) return "High";
  if (uv <= 10) return "Very High";
  return "Extreme";
}

// ── Forecast ───────────────────────────────────────────────────────────────
function getForecast(city) {
  fetch(`${BASE}/forecast?q=${encodeURIComponent(city)}&appid=${API_KEY}&units=metric`)
    .then(r => r.json())
    .then(data => {
      if (!data.list) return;
      renderForecast(data.list);
      renderHourly(data.list);
    })
    .catch(() => {});
}

function renderForecast(list) {
  // Pick one entry per day (every 8th = ~24h)
  let html = "";
  const days = [];
  for (let i = 0; i < list.length; i += 8) {
    days.push(list[i]);
  }
  days.slice(0, 5).forEach(day => {
    const date = new Date(day.dt * 1000);
    const label = date.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
    html += `
      <div class="forecast-card">
        <p class="fc-date">${label}</p>
        <img src="https://openweathermap.org/img/wn/${day.weather[0].icon}@2x.png" alt="${day.weather[0].description}"/>
        <p class="fc-temp">${Math.round(day.main.temp)}°C</p>
        <p class="fc-desc">${capitalise(day.weather[0].description)}</p>
        <p class="fc-humidity">💧 ${day.main.humidity}%</p>
      </div>`;
  });
  document.getElementById("forecast").innerHTML = html || "<p class='placeholder-text'>No forecast data.</p>";
}

function renderHourly(list) {
  let html = "";
  list.slice(0, 6).forEach(item => {
    const time = new Date(item.dt * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    html += `
      <div class="forecast-card">
        <p class="fc-date">${time}</p>
        <img src="https://openweathermap.org/img/wn/${item.weather[0].icon}.png" alt="${item.weather[0].description}"/>
        <p class="fc-temp">${Math.round(item.main.temp)}°C</p>
        <p class="fc-desc">${capitalise(item.weather[0].description)}</p>
      </div>`;
  });
  document.getElementById("pastWeather").innerHTML = html || "<p class='placeholder-text'>No hourly data.</p>";
}

// ── Dynamic Background ─────────────────────────────────────────────────────
function applyBackground(weatherMain) {
  const gradients = {
    Clear:        "linear-gradient(135deg, #f7971e, #ffd200)",
    Rain:         "linear-gradient(135deg, #4e54c8, #8f94fb)",
    Drizzle:      "linear-gradient(135deg, #4e54c8, #8f94fb)",
    Clouds:       "linear-gradient(135deg, #757f9a, #d7dde8)",
    Snow:         "linear-gradient(135deg, #cfd9df, #e2ebf0)",
    Thunderstorm: "linear-gradient(135deg, #0f0c29, #302b63)",
    Mist:         "linear-gradient(135deg, #606c88, #3f4c6b)",
    Fog:          "linear-gradient(135deg, #606c88, #3f4c6b)",
    Haze:         "linear-gradient(135deg, #a18cd1, #fbc2eb)",
  };
  document.body.style.backgroundImage = gradients[weatherMain] || "linear-gradient(135deg, #1e3c72, #2a5298)";
  document.body.style.backgroundSize  = "cover";
}

// ── City Clock ─────────────────────────────────────────────────────────────
function startCityClock(timezoneOffset) {
  if (clockInterval) clearInterval(clockInterval);
  function tick() {
    const now    = new Date();
    const utcMs  = now.getTime() + now.getTimezoneOffset() * 60000;
    const cityMs = utcMs + timezoneOffset * 1000;
    const city   = new Date(cityMs);
    document.getElementById("clock").textContent = city.toLocaleTimeString([], {
      hour: "2-digit", minute: "2-digit", second: "2-digit"
    });
  }
  tick();
  clockInterval = setInterval(tick, 1000);
}

// ── Animated Clouds ────────────────────────────────────────────────────────
const cloudWrap = document.getElementById("cloudWrap");

function createCloud() {
  const cloud = document.createElement("div");
  cloud.classList.add("cloud");
  const size = Math.random() * 100 + 60;
  cloud.style.cssText = `
    width: ${size}px;
    height: ${size * 0.6}px;
    top: ${Math.random() * 60}%;
    opacity: ${Math.random() * 0.4 + 0.2};
    animation-duration: ${Math.random() * 50 + 40}s;
    filter: blur(${Math.random() * 2}px);
  `;
  cloudWrap.appendChild(cloud);
  cloud.addEventListener("animationend", () => cloud.remove());
}

for (let i = 0; i < 6; i++) createCloud();
setInterval(createCloud, 4000);

// ── Helpers ────────────────────────────────────────────────────────────────
function formatTime(ts) {
  return new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function capitalise(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function showLoading() {
  const el = document.getElementById("weatherResult");
  el.classList.remove("hidden");
  el.innerHTML = `<div class="loading-msg">⏳ Loading weather data...</div>`;
}

function showError(msg) {
  const el = document.getElementById("weatherResult");
  el.classList.remove("hidden");
  el.innerHTML = `<div class="error-msg">⚠️ ${msg}</div>`;
}