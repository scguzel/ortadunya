// ═══════════════════════════════════════════
// ORTA DÜNYA ZAMAN ÇİZELGESİ — SCRIPT.JS
// ═══════════════════════════════════════════

// Google Sheets Yayınlanmış URL'leri
const GANDALF_SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vQGzjiUWgPIysgNwiqwwz0jwoiHHveU7Fm9hHoHi6idqQ1tOkZCYQAFY-YBDUiZ3T6GO7S8lk3nVl6o/pubhtml";
const GENERAL_SHEET_URL = "https://docs.google.com/spreadsheets/d/e/2PACX-1vSpoKAaMjiMzLHj-b62cyxGjAZsKAsRr0DKRrLyxrn7V_KCYkaIp18-j4ACMw6mT10_3TGXuNJn52xZ/pubhtml";

// TimelineJS Seçenekleri
const timelineOptions = {
    hash_bookmark: true,
    initial_zoom: 2,
    start_at_slide: 0,
    font: 'cinzel-decorative',
    lang: 'tr',
    height: '100%',
    width: '100%'
};

/**
 * Sayfa yüklendiğinde çalışacak ana fonksiyon
 */
document.addEventListener('DOMContentLoaded', function() {
    console.log("Orta Dünya Zaman Çizelgesi başlatılıyor...");
    
    // Varsayılan olarak Gandalf verilerini yükle
    loadTimeline(GANDALF_SHEET_URL);
    
    // Karakter seçici butonları için olay dinleyicileri
    const charButtons = document.querySelectorAll('.char-pill');
    charButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            if (this.disabled) return;
            
            // Aktif butonu güncelle
            charButtons.forEach(b => b.classList.remove('on'));
            this.classList.add('on');
            
            // Seçilen karaktere göre veriyi yükle
            const char = this.getAttribute('data-char');
            if (char === 'gandalf') {
                loadTimeline(GANDALF_SHEET_URL);
            } else if (char === 'general') {
                loadTimeline(GENERAL_SHEET_URL);
            }
        });
    });
    
    // Arama kutusu (TimelineJS'in kendi arama özelliği olmadığı için basit bir filtreleme simülasyonu)
    const searchInput = document.getElementById('srch');
    searchInput.addEventListener('keypress', function(e) {
        if (e.key === 'Enter') {
            const query = this.value.toLowerCase();
            console.log("Arama yapılıyor:", query);
            // TimelineJS API üzerinden belirli bir slayta gitme özelliği eklenebilir
        }
    });
});

/**
 * TimelineJS'i belirli bir veri kaynağı ile yükler
 * @param {string} sourceUrl - Google Sheets pubhtml URL'si
 */
function loadTimeline(sourceUrl) {
    // Önceki timeline'ı temizle (varsa)
    const container = document.getElementById('timeline-embed');
    container.innerHTML = '';
    
    // TimelineJS3'ü başlat
    // Not: TimelineJS doğrudan Google Sheets pubhtml linkini kabul eder
    window.timeline = new TL.Timeline('timeline-embed', sourceUrl, timelineOptions);
}
