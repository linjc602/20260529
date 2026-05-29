import { useState, useEffect } from 'react'
import './App.css'

// 注意：請將此處替換為你部署 GAS 後獲得的網頁應用程式網址
const GOOGLE_SCRIPT_URL = 'YOUR_GOOGLE_SCRIPT_WEB_APP_URL';

function App() {
  const [events, setEvents] = useState([]);
  const [categories, setCategories] = useState(['學期課程', '重要截止', '教學活動', '行政會議', '學生活動', '假日', '招生相關']);
  const [newCategory, setNewCategory] = useState('');
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [currentMonth, setCurrentMonth] = useState(new Date()); // 用於追蹤當前顯示的月份
  const [formData, setFormData] = useState({
    summary: '',
    start: '',
    end: '',
    category: '學期課程'
  });

  // 1. 自動讀取：網頁開啟時從 Google Sheet 抓取資料
  useEffect(() => {
    const loadData = async () => {
      if (GOOGLE_SCRIPT_URL.includes('YOUR_')) return;
      try {
        const response = await fetch(GOOGLE_SCRIPT_URL);
        const data = await response.json();
        if (Array.isArray(data)) {
          setEvents(data);
        }
        setIsInitialLoad(false);
      } catch (err) {
        console.error("讀取失敗:", err);
        setIsInitialLoad(false);
      }
    };
    loadData();
  }, []);

  // 2. 自動上傳：當 events 變動時自動同步到 Google Sheet
  useEffect(() => {
    if (isInitialLoad || GOOGLE_SCRIPT_URL.includes('YOUR_')) return;

    const syncTimer = setTimeout(async () => {
      try {
        await fetch(GOOGLE_SCRIPT_URL, {
          method: 'POST',
          mode: 'no-cors',
          body: JSON.stringify({ action: 'sync_all', events })
        });
      } catch (err) {
        console.error("同步失敗:", err);
      }
    }, 1000); // 延遲 1 秒上傳避免頻繁請求

    return () => clearTimeout(syncTimer);
  }, [events, isInitialLoad]);

  // 計算日曆格子邏輯
  const getDaysInMonth = (date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1).getDay(); // 本月第一天是星期幾
    const daysInMonth = new Date(year, month + 1, 0).getDate(); // 本月總共有幾天
    
    const days = [];
    // 填充月初空白
    for (let i = 0; i < firstDay; i++) days.push(null);
    // 填充日期
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }
    return days;
  };

  const changeMonth = (offset) => {
    const next = new Date(currentMonth);
    next.setMonth(currentMonth.getMonth() + offset);
    setCurrentMonth(next);
  };

  const getEventsForDate = (date) => {
    if (!date) return [];
    const dateStr = date.toISOString().split('T')[0];
    return events.filter(ev => {
      // 檢查日期是否在開始與結束之間 (含)
      return dateStr >= ev.start && dateStr <= ev.end;
    });
  };

  // 匯出 .ics
  const exportICS = () => {
    let icsString = "BEGIN:VCALENDAR\nVERSION:2.0\nPRODID:-//MyCalendarApp//CN\n";
    events.forEach(ev => {
      const start = ev.start.replace(/-/g, '');
      const end = ev.end.replace(/-/g, '');
      icsString += "BEGIN:VEVENT\n";
      icsString += `UID:${ev.id}@myapp.com\n`;
      icsString += `SUMMARY:${ev.summary}\n`;
      icsString += `DTSTART;VALUE=DATE:${start}\n`;
      icsString += `DTEND;VALUE=DATE:${end}\n`;
      icsString += `CATEGORIES:${ev.category}\n`;
      icsString += "END:VEVENT\n";
    });
    icsString += "END:VCALENDAR";

    const blob = new Blob([icsString], { type: 'text/calendar;charset=utf-8' });
    const link = document.createElement('a');
    link.href = window.URL.createObjectURL(blob);
    link.download = "calendar-events.ics";
    link.click();
  };

  // 匯入 .ics
  const importICS = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target.result;
      const vevents = text.split("BEGIN:VEVENT");
      const imported = vevents.slice(1).map(item => {
        const summary = item.match(/SUMMARY:(.*)/)?.[1]?.replace(/\\/g, '').trim() || "未命名事項";
        const startRaw = item.match(/DTSTART.*:(.*)/)?.[1] || "";
        const endRaw = item.match(/DTEND.*:(.*)/)?.[1] || "";
        const cat = item.match(/CATEGORIES:(.*)/)?.[1]?.split(',')[0]?.trim() || "學期課程";

        const format = (raw) => raw.length >= 8 ? `${raw.slice(0,4)}-${raw.slice(4,6)}-${raw.slice(6,8)}` : "";
        return { id: Date.now() + Math.random(), summary, start: format(startRaw), end: format(endRaw), category: cat };
      });
      setEvents([...events, ...imported]);
    };
    reader.readAsText(file);
  };

  // 同步到 Google Sheet
  const handleAddEvent = (e) => {
    e.preventDefault();
    setEvents([...events, { ...formData, id: Date.now() }]);
    setFormData({ ...formData, summary: '', start: '', end: '' });
  };

  const handleAddCategory = () => {
    if (newCategory && !categories.includes(newCategory)) {
      setCategories([...categories, newCategory]);
      setNewCategory('');
    }
  };

  return (
    <div className="app-container">
      <header>
        <div className="title-area">
          <h1>📅 2026 雲端行事曆</h1>
          <p className="sync-status">{isInitialLoad ? "資料載入中..." : "☁️ 已連線至 Google Sheet"}</p>
        </div>
        <div className="actions">
          <button onClick={exportICS}>匯出 .ics</button>
          <input type="file" id="ics-file" accept=".ics" onChange={importICS} hidden />
          <label htmlFor="ics-file" className="btn-label">匯入 .ics</label>
        </div>
      </header>

      <section className="editor">
        <div className="card">
          <h3>新增事件</h3>
          <form onSubmit={handleAddEvent}>
            <input type="text" placeholder="標題" value={formData.summary} onChange={e => setFormData({...formData, summary: e.target.value})} required />
            <input type="date" value={formData.start} onChange={e => setFormData({...formData, start: e.target.value})} required />
            <input type="date" value={formData.end} onChange={e => setFormData({...formData, end: e.target.value})} required />
            <select value={formData.category} onChange={e => setFormData({...formData, category: e.target.value})}>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
            <button type="submit">加入</button>
          </form>
        </div>

        <div className="card">
          <h3>管理分類</h3>
          <div className="flex">
            <input type="text" placeholder="新分類名稱" value={newCategory} onChange={e => setNewCategory(e.target.value)} />
            <button onClick={handleAddCategory}>新增</button>
          </div>
        </div>
      </section>


      <main className="calendar-view">
        <div className="calendar-header">
          <button onClick={() => changeMonth(-1)}>上個月</button>
          <h2>{currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月</h2>
          <button onClick={() => changeMonth(1)}>下個月</button>
        </div>
        
        <div className="calendar-grid">
          {['日', '一', '二', '三', '四', '五', '六'].map(d => (
            <div key={d} className="weekday-header">{d}</div>
          ))}
          {getDaysInMonth(currentMonth).map((date, idx) => (
            <div key={idx} className={`day-cell ${!date ? 'empty' : ''} ${date?.toDateString() === new Date().toDateString() ? 'today' : ''}`}>
              <span className="day-num">{date ? date.getDate() : ''}</span>
              <div className="day-events">
                {getEventsForDate(date).map(ev => (
                  <div key={ev.id} className={`event-pill cat-${ev.category}`} title={ev.summary}>
                    {ev.summary}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <section className="raw-list-info">
          <h3>所有詳細清單</h3>
          <div className="list-scroll">
            {events.map(ev => (
              <div key={ev.id} className="list-item">
                <span className={`badge cat-${ev.category}`}>{ev.category}</span>
                <strong>{ev.summary}</strong>
                <small>{ev.start} ~ {ev.end}</small>
                <button className="btn-del-small" onClick={() => setEvents(events.filter(e => e.id !== ev.id))}>刪除</button>
              </div>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}

export default App;
