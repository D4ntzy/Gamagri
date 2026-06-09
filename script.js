// Token otentikasi Blynk (Deklarasi Global HANYA SEKALI)
const AUTH_TOKEN = "ssoDeeGx7FZINt-WCalqwxOX3MqXHrZK";

// Array untuk menyimpan riwayat data grafik
const labels = [];
const moistureData = [];
const tempData = [];
const phData = [];

// Variabel penampung Chart agar bisa diakses global
let moistureChart, tempChart, phChart;

/* ================= BLYNK API FUNCTIONS ================= */

async function getPin(pin) {
    try {
        const response = await fetch(`https://blynk.cloud/external/api/get?token=${AUTH_TOKEN}&pin=${pin}`);
        return await response.text();
    } catch (err) {
        console.error(`Gagal mengambil data dari ${pin}:`, err);
        return "0";
    }
}

async function writePin(pin, value) {
    try {
        await fetch(`https://blynk.cloud/external/api/update?token=${AUTH_TOKEN}&pin=${pin}&value=${value}`);
        console.log(`Berhasil mengubah status ${pin} menjadi: ${value}`);
    } catch (err) {
        console.error(`Gagal mengirim data ke ${pin}:`, err);
    }
}

async function getStatus() {
    try {
        const response = await fetch(`https://blynk.cloud/external/api/isHardwareConnected?token=${AUTH_TOKEN}`);
        return await response.text();
    } catch {
        return "false";
    }
}

/* ================= CHART MANAGEMENT ================= */

function createLineChart(ctxElement, labelName, dataArray, colorHex) {
    if (!ctxElement) return null;
    return new Chart(ctxElement, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: labelName,
                data: dataArray,
                borderColor: colorHex,
                borderWidth: 2,
                pointRadius: 1,
                fill: false,
                tension: 0.1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { display: false } },
            scales: {
                x: { display: false },
                y: { display: true }
            }
        }
    });
}

/* ================= GAUGE RING CALCULATION ================= */

function setGaugeValue(gaugeId, value, maxScale) {
    const gaugeCircle = document.getElementById(gaugeId);
    if (!gaugeCircle) return;
    
    const radius = gaugeCircle.r.baseVal.value;
    const circumference = 2 * Math.PI * radius;
    
    const safeValue = Math.min(maxScale, Math.max(0, Number(value)));
    const offset = circumference - (safeValue / maxScale) * circumference;
    
    gaugeCircle.style.strokeDasharray = `${circumference}`;
    gaugeCircle.style.strokeDashoffset = offset;
}

/* ================= MAIN DASHBOARD LOOP ================= */

async function updateDashboard() {
    try {
        const moisture = await getPin("V0");
        const temp = await getPin("V1");
        const ph = await getPin("V2");
        const switch1Status = await getPin("V3");
        const switch2Status = await getPin("V4");
        
        const sw1 = document.getElementById("switch1");
        const sw2 = document.getElementById("switch2");
        if (sw1) sw1.checked = (switch1Status.trim() === "1");
        if (sw2) sw2.checked = (switch2Status.trim() === "1");

        const mTxt = document.getElementById("moistureTxt");
        const tTxt = document.getElementById("tempTxt");
        const pTxt = document.getElementById("phTxt");
        if (mTxt) mTxt.innerText = moisture;
        if (tTxt) tTxt.innerText = temp;
        if (pTxt) pTxt.innerText = Number(ph).toFixed(2);

        setGaugeValue("moistureGauge", moisture, 100); 
        setGaugeValue("tempGauge", temp, 100);          
        setGaugeValue("phGauge", ph, 14);  
        
        const tempRing = document.getElementById("tempGauge");
        if (tempRing) {
            tempRing.style.stroke = Number(temp) === 0 ? "#d1d5db" : "#ef4444";
        }

        const now = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        labels.push(now);
        moistureData.push(Number(moisture));
        tempData.push(Number(temp));
        phData.push(Number(ph));

        if (labels.length > 15) {
            labels.shift();
            moistureData.shift();
            tempData.shift();
            phData.shift();
        }

        if (moistureData.length > 0) {
            ["moisture", "temp", "ph"].forEach(id => {
                const noData = document.getElementById(`${id}NoData`);
                const chartEl = document.getElementById(`${id}Chart`);
                if (noData) noData.style.display = "none";
                if (chartEl) chartEl.style.display = "block";
            });
        }

        if (moistureChart) moistureChart.update();
        if (tempChart) tempChart.update();
        if (phChart) phChart.update();

        const status = await getStatus();
        const statusDot = document.getElementById("statusDot");
        const statusText = document.getElementById("statusText");

        if (statusDot && statusText) {
            if (status === "true") {
                statusDot.style.backgroundColor = "#10b981";
                statusText.innerText = "Active";
            } else {
                statusDot.style.backgroundColor = "#9ca3af";
                statusText.innerText = "Inactive";
            }
        }
    } catch (error) {
        console.error("Gagal memperbarui dasbor:", error);
    }
}

/* ================= INITIALIZATION & DOM EVENTS ================= */

// Semua interaksi DOM dibungkus di sini untuk mencegah error HTML belum load dan duplikasi event
document.addEventListener('DOMContentLoaded', function() {

    // 1. Inisialisasi Grafik
    moistureChart = createLineChart(document.getElementById('moistureChart'), 'Kelembapan', moistureData, '#facc15');
    tempChart = createLineChart(document.getElementById('tempChart'), 'Suhu', tempData, '#9ca3af');
    phChart = createLineChart(document.getElementById('phChart'), 'pH', phData, '#111827');

    // 2. Jalankan dashboard loop pertama kali, lalu berulang setiap 5 detik
    updateDashboard();
    setInterval(updateDashboard, 5000);

    // 3. Switch Interaction Logic
    const sw1 = document.getElementById("switch1");
    const sw2 = document.getElementById("switch2");
    if (sw1) sw1.addEventListener("change", function() { writePin("V3", this.checked ? "1" : "0"); });
    if (sw2) sw2.addEventListener("change", function() { writePin("V4", this.checked ? "1" : "0"); });

    // 4. Tab Interaction Logic
    const tabItems = document.querySelectorAll('.tabs-row .tab-item');
    tabItems.forEach(tab => {
        tab.addEventListener('click', function() {
            tabItems.forEach(t => t.classList.remove('active'));
            this.classList.add('active');
            const selectedTimeRange = this.childNodes[0].nodeValue.trim();
            console.log(`Memuat data riwayat untuk: ${selectedTimeRange}`);
        });
    });

    // 5. Copy Token Logic (Terekspos ke window untuk onclick HTML)
    window.copyAuthToken = function(event) {
        event.preventDefault(); 
        navigator.clipboard.writeText(AUTH_TOKEN).then(() => {
            const toast = document.getElementById("toastNotification");
            if (toast) {
                toast.classList.add("show");
                setTimeout(() => toast.classList.remove("show"), 3000);
            }
        }).catch(err => console.error('Gagal menyalin token: ', err));
    };

    // 6. Dashboard Edit Mode Logic
    const editBtn = document.querySelector('.btn-edit');
    const dashboardGrid = document.querySelector('.dashboard-grid');
    const allCards = document.querySelectorAll('.card');
    let isEditMode = false;
    let draggedCard = null;

    if (editBtn && dashboardGrid) {
        allCards.forEach(card => {
            const controls = document.createElement('div');
            controls.className = 'card-edit-controls';
            controls.innerHTML = `
                <button onclick="resizeCard(event, this, -1)" title="Perkecil Lebar">-</button>
                <button onclick="resizeCard(event, this, 1)" title="Perbesar Lebar">+</button>
            `;
            card.appendChild(controls);

            card.addEventListener('dragstart', function(e) {
                if (!isEditMode) { e.preventDefault(); return; }
                draggedCard = this;
                setTimeout(() => this.classList.add('dragging'), 0);
            });
            card.addEventListener('dragover', function(e) {
                e.preventDefault();
                if (this !== draggedCard && isEditMode) this.classList.add('drag-over');
            });
            card.addEventListener('dragleave', function(e) { this.classList.remove('drag-over'); });
            card.addEventListener('drop', function(e) {
                e.preventDefault();
                this.classList.remove('drag-over');
                if (this !== draggedCard && isEditMode) {
                    let allCurrentCards = Array.from(dashboardGrid.querySelectorAll('.card'));
                    let draggedIndex = allCurrentCards.indexOf(draggedCard);
                    let droppedIndex = allCurrentCards.indexOf(this);
                    this.parentNode.insertBefore(draggedCard, draggedIndex < droppedIndex ? this.nextSibling : this);
                }
            });
            card.addEventListener('dragend', function(e) {
                this.classList.remove('dragging');
                allCards.forEach(c => c.classList.remove('drag-over'));
            });
        });

        editBtn.addEventListener('click', () => {
            isEditMode = !isEditMode;
            if (isEditMode) {
                dashboardGrid.classList.add('edit-mode');
                editBtn.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg> Finish`;
                editBtn.style.color = "#10b981"; 
                allCards.forEach(c => c.setAttribute('draggable', 'true'));
            } else {
                dashboardGrid.classList.remove('edit-mode');
                editBtn.innerHTML = `<svg viewBox="0 0 24 24" width="26" height="26" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round" style="margin-right: 8px;"><rect x="3" y="3" width="4" height="4" rx="1"></rect><rect x="10" y="3" width="4" height="4" rx="1"></rect><rect x="17" y="3" width="4" height="4" rx="1"></rect><rect x="3" y="10" width="4" height="4" rx="1"></rect><rect x="3" y="17" width="4" height="4" rx="1"></rect><path d="M14.7 13.3a2.5 2.5 0 0 0 3.5-3.5"></path><path d="M18.2 9.8l3.3-3.3a1.5 1.5 0 0 0-2.1-2.1l-3.3 3.3a2.5 2.5 0 0 0-3.5 3.5l-5.3 5.3a2 2 0 0 0 2.8 2.8l5.3-5.3"></path></svg> Edit`;
                editBtn.style.color = ""; 
                allCards.forEach(c => c.removeAttribute('draggable'));
            }
        });
    }

    // Fungsi Resize Kartu
    window.resizeCard = function(event, btnElement, changeValue) {
        event.stopPropagation(); 
        const card = btnElement.closest('.card');
        let currentSpan = card.style.gridColumn ? parseInt(card.style.gridColumn.replace('span ', '')) : null;
        
        if (!currentSpan) {
            const spanClass = Array.from(card.classList).find(c => c.startsWith('span-'));
            currentSpan = spanClass ? parseInt(spanClass.match(/span-(\d)/)[1]) : 2;
        }

        let newSpan = Math.max(1, Math.min(6, currentSpan + changeValue));
        card.style.gridColumn = `span ${newSpan}`;
        window.dispatchEvent(new Event('resize')); 
    };

    // 7. Modal Upgrade Plan Logic
    const planModal = document.getElementById('planModal');
    window.closePlanModal = function() {
        if (planModal) planModal.classList.remove('show');
    };

    document.addEventListener('click', function(event) {
        const upgradeBtn = event.target.closest('.btn-upgrade');
        if (upgradeBtn) {
            event.preventDefault();
            event.stopPropagation();
            if (planModal) planModal.classList.add('show');
        }
        if (event.target === planModal) {
            window.closePlanModal();
        }
    });

    // 8. Custom Dropdown Logic
    const dropdown = document.getElementById('productionDropdown');
    const dropdownSelected = document.getElementById('dropdownSelected');
    const selectedValue = document.getElementById('selectedValue');
    const dropdownItems = document.querySelectorAll('.dropdown-item');

    if(dropdownSelected && dropdown) {
        dropdownSelected.addEventListener('click', function(e) {
            e.stopPropagation();
            dropdown.classList.toggle('open');
        });

        dropdownItems.forEach(item => {
            item.addEventListener('click', function(e) {
                e.stopPropagation(); 
                dropdownItems.forEach(el => el.classList.remove('active'));
                this.classList.add('active');
                
                const newValue = this.getAttribute('data-value');
                if (selectedValue) selectedValue.innerText = newValue;
                
                const planSummary = document.querySelector('.col-plan:last-child .plan-summary');
                if (planSummary) planSummary.innerText = newValue + " Devices and Users";

                dropdown.classList.remove('open');
            });
        });

        document.addEventListener('click', function(e) {
            if (!dropdown.contains(e.target)) dropdown.classList.remove('open');
        });
    }

    // 9. Billing Toggle Logic
    const billingToggle = document.getElementById('billingToggle');
    const lblMonthly = document.getElementById('lbl-monthly');
    const lblYearly = document.getElementById('lbl-yearly');
    const priceStarter = document.getElementById('price-starter');
    const pricePrototype = document.getElementById('price-prototype');
    const priceProduction = document.getElementById('price-production');

    if (billingToggle) {
        billingToggle.addEventListener('change', function() {
            if (this.checked) {
                if (lblMonthly) lblMonthly.className = 'inactive';
                if (lblYearly) lblYearly.className = 'active';
                if (priceStarter) priceStarter.innerText = '24.08';
                if (pricePrototype) pricePrototype.innerText = '83';
                if (priceProduction) priceProduction.innerText = '166';
            } else {
                if (lblMonthly) lblMonthly.className = 'active';
                if (lblYearly) lblYearly.className = 'inactive';
                if (priceStarter) priceStarter.innerText = '29';
                if (pricePrototype) pricePrototype.innerText = '99';
                if (priceProduction) priceProduction.innerText = '199';
            }
        });
    }
});

/* ================= 8 & 9. INTEGRATED DROPDOWN & BILLING TOGGLE LOGIC ================= */
    
    // 1. Data Harga Resmi/Simulasi Paket Production sesuai pilihan angka di Gambar
    const productionPrices = {
        "100":  { monthly: "199", yearly: "159" },
        "200":  { monthly: "299", yearly: "239" },
        "300":  { monthly: "399", yearly: "319" },
        "400":  { monthly: "499", yearly: "399" },
        "500":  { monthly: "599", yearly: "479" },
        "750":  { monthly: "799", yearly: "639" },
        "1000": { monthly: "999", yearly: "799" }
    };

    // State Aplikasi (Penyimpan kondisi aktif saat ini)
    let currentDeviceCount = "100"; 
    let isYearly = false;           

    // Ambil semua elemen DOM terkait dari HTML
    const billingToggle = document.getElementById('billingToggle');
    const toggleWrapper = document.querySelector('.toggle-container') || (billingToggle ? billingToggle.parentElement : null);
    const lblMonthly = document.getElementById('lbl-monthly');
    const lblYearly = document.getElementById('lbl-yearly');
    
    const priceStarter = document.getElementById('price-starter');
    const pricePrototype = document.getElementById('price-prototype');
    const priceProduction = document.getElementById('price-production');

    // Fungsi utama pencatat & pembaru harga di layar dashboard/modal
    function updatePricingUI() {
        // A. Perbarui Teks Harga Paket Starter & Prototype (Bulanan vs Tahunan)
        if (isYearly) {
            if (priceStarter) priceStarter.innerText = '24.08';
            if (pricePrototype) pricePrototype.innerText = '83';
        } else {
            if (priceStarter) priceStarter.innerText = '29';
            if (pricePrototype) pricePrototype.innerText = '99';
        }

        // B. Perbarui Teks Harga Paket Production secara dinamis berdasarkan 2 variabel
        if (priceProduction && productionPrices[currentDeviceCount]) {
            priceProduction.innerText = isYearly 
                ? productionPrices[currentDeviceCount].yearly 
                : productionPrices[currentDeviceCount].monthly;
        }

        // C. Perbarui style text highlight (Active/Inactive) pada label kiri-kanan sakelar
        if (lblMonthly) lblMonthly.className = isYearly ? 'inactive' : 'active';
        if (lblYearly) lblYearly.className = isYearly ? 'active' : 'inactive';

        // D. Paksa visual komponen internal sakelar bergeser dengan memanipulasi class parent
        if (toggleWrapper) {
            if (isYearly) {
                toggleWrapper.classList.add('yearly-active');
                toggleWrapper.classList.remove('monthly-active');
            } else {
                toggleWrapper.classList.add('monthly-active');
                toggleWrapper.classList.remove('yearly-active');
            }
        }
    }

    // --- LOGIKA EVENT TOMBOL SWITCH / TOGGLE ---
    if (billingToggle) {
        billingToggle.addEventListener('change', function() {
            isYearly = this.checked; // true jika bergeser ke yearly, false jika monthly
            updatePricingUI();
        });
    }

    // --- LOGIKA EVENT MENU DROPDOWN LIST (100 - 1000) ---
    const dropdown = document.getElementById('productionDropdown');
    const dropdownSelected = document.getElementById('dropdownSelected');
    const selectedValue = document.getElementById('selectedValue');
    const dropdownItems = document.querySelectorAll('.dropdown-item');

    if (dropdownSelected && dropdown) {
        // Aksi klik untuk buka-tutup list dropdown
        dropdownSelected.addEventListener('click', function(e) {
            e.stopPropagation();
            dropdown.classList.toggle('open');
        });

        // Loop mendeteksi angka berapa yang diklik user di dalam list
        dropdownItems.forEach(item => {
            item.addEventListener('click', function(e) {
                e.stopPropagation(); 
                
                // Pindahkan penanda class 'active' ke angka yang baru diklik
                dropdownItems.forEach(el => el.classList.remove('active'));
                this.classList.add('active');
                
                // Tangkap nilai attribute data-value dari element HTML (ex: "300")
                const newValue = this.getAttribute('data-value');
                currentDeviceCount = newValue; // Simpan ke state global kita
                
                // Ganti text angka utama yang nampak pada kotak dropdown
                if (selectedValue) selectedValue.innerText = newValue;
                
                // Ganti teks ringkasan info di bawah kolom (Contoh: "300 Devices and Users")
                const planSummary = document.querySelector('.col-plan:last-child .plan-summary') || document.querySelector('.plan-summary-production');
                if (planSummary) {
                    planSummary.innerText = newValue + " Devices and Users";
                }

                // Kalkulasi ulang harga saat itu juga!
                updatePricingUI();

                // Tutup otomatis list menunya setelah memilih
                dropdown.classList.remove('open');
            });
        });

        // Penutup cadangan: Jika user klik area sembarang di luar modal, dropdown ikut menutup
        document.addEventListener('click', function(e) {
            if (!dropdown.contains(e.target)) {
                dropdown.classList.remove('open');
            }
        });
    }


    
    // Jalankan satu kali di awal agar layout tersetting rapi saat halaman pertama terbuka
    updatePricingUI();

