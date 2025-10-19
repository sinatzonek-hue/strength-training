// 12주 스트렝스 발달 프로그램 - 최적 자동증량 & 휴식시간 (PWA 버전)

// 프로그램 데이터
const programData = {
    weeks: [
        { week: 1, phase: "볼륨", intensity: 0.85, sets: 5, reps: 5 },
        { week: 2, phase: "볼륨", intensity: 0.86, sets: 5, reps: 5 },
        { week: 3, phase: "볼륨", intensity: 0.87, sets: 5, reps: 5 },
        { week: 4, phase: "볼륨", intensity: 0.88, sets: 5, reps: 4 },
        { week: 5, phase: "강도", intensity: 0.90, sets: 5, reps: 3 },
        { week: 6, phase: "강도", intensity: 0.91, sets: 5, reps: 3 },
        { week: 7, phase: "강도", intensity: 0.92, sets: 5, reps: 3 },
        { week: 8, phase: "강도", intensity: 0.93, sets: 5, reps: 3 },
        { week: 9, phase: "피킹", intensity: 0.95, sets: 5, reps: 2 },
        { week: 10, phase: "피킹", intensity: 0.96, sets: 5, reps: 2 },
        { week: 11, phase: "피킹", intensity: 0.97, sets: 5, reps: 2 },
        { week: 12, phase: "피킹", intensity: 0.98, sets: 5, reps: 1 }
    ]
};

// 최적 휴식시간 데이터
const restTimes = {
    mainLift: "3-5분",        
    mainLiftWarmup: "1-2분",  
    mcgill: "10-20초",        
    bulgarian: "90초-2분",    
    lateral: "60-90초"        
};

// Service Worker 등록
if ('serviceWorker' in navigator) {
    window.addEventListener('load', function() {
        const swCode = `
const CACHE_NAME = 'strength-program-v1';
const urlsToCache = [
  './',
  './index.html',
  './style.css', 
  './app.js'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(urlsToCache))
  );
});

self.addEventListener('fetch', event => {
  event.respondWith(
    caches.match(event.request)
      .then(response => response || fetch(event.request))
  );
});`;
        
        const blob = new Blob([swCode], { type: 'application/javascript' });
        const swUrl = URL.createObjectURL(blob);
        
        navigator.serviceWorker.register(swUrl)
            .then(function(registration) {
                console.log('ServiceWorker 등록 성공:', registration.scope);
            })
            .catch(function(error) {
                console.log('ServiceWorker 등록 실패:', error);
            });
    });
}

// localStorage 데이터 관리
function saveInputData(data) {
    try {
        localStorage.setItem('strengthProgramInputs', JSON.stringify(data));
    } catch (e) {
        console.warn('localStorage 저장 실패:', e);
    }
}

function loadInputData() {
    try {
        const saved = localStorage.getItem('strengthProgramInputs');
        return saved ? JSON.parse(saved) : {};
    } catch (e) {
        console.warn('localStorage 로드 실패:', e);
        return {};
    }
}

// 체크박스 상태 저장/불러오기
function saveCheckboxState(week, exercise, set, checked) {
    try {
        const key = `checkbox_w${week}_${exercise}_s${set}`;
        localStorage.setItem(key, checked.toString());
    } catch (e) {
        console.warn('체크박스 상태 저장 실패:', e);
    }
}

function loadCheckboxState(week, exercise, set) {
    try {
        const key = `checkbox_w${week}_${exercise}_s${set}`;
        return localStorage.getItem(key) === 'true';
    } catch (e) {
        console.warn('체크박스 상태 로드 실패:', e);
        return false;
    }
}

// 체크박스 변경 핸들러
function handleCheckboxChange(checkbox) {
    const week = checkbox.dataset.week;
    const exercise = checkbox.dataset.exercise;
    const set = checkbox.dataset.set;
    saveCheckboxState(week, exercise, set, checkbox.checked);
}

// 2.5kg 단위로 반올림
function roundToNearestPlate(weight) {
    return Math.round(weight / 1.25) * 1.25;
}

// 차기 사이클 예상치 계산 함수
function calculateNextCycleValues(inputs) {
    const squatMax = inputs.squat || 0;
    const benchMax = inputs.bench || 0;
    const deadliftMax = inputs.deadlift || 0;
    const ohpMax = inputs.ohp || 0;
    const mcgillBase = inputs.mcgill || 0;
    const bulgarianBase = inputs.bulgarian || 0;
    const lateralBase = inputs.lateral || 0;
    
    // 12주차 98% 무게로 성공 시 예상 1RM (연구 기반 증가율)
    const nextSquat = Math.round((squatMax * 1.075) / 2.5) * 2.5; // 7.5% 증가
    const nextBench = Math.round((benchMax * 1.05) / 2.5) * 2.5;  // 5% 증가
    const nextDeadlift = Math.round((deadliftMax * 1.075) / 2.5) * 2.5; // 7.5% 증가
    const nextOhp = Math.round((ohpMax * 1.05) / 2.5) * 2.5;     // 5% 증가
    
    // 보조운동 추천 무게 (점진적 증가)
    const nextMcgill = mcgillBase + 2.5;
    const nextBulgarian = bulgarianBase + 5;
    const nextLateral = Math.round((lateralBase + 2) / 2) * 2; // 2kg 단위
    
    return {
        squat: nextSquat,
        bench: nextBench,
        deadlift: nextDeadlift,
        ohp: nextOhp,
        mcgill: nextMcgill,
        bulgarian: nextBulgarian,
        lateral: nextLateral
    };
}

// 워밍업 체크박스 생성
function generateWarmupCheckboxes(week, exercise) {
    const warmupSets = ['빈바×5회', '60%×5회', '80%×2회'];
    let checkboxes = '<div class="warmup-checkboxes">';
    
    warmupSets.forEach((set, index) => {
        const isChecked = loadCheckboxState(week, exercise, `warmup${index + 1}`);
        const checkedAttr = isChecked ? 'checked' : '';
        checkboxes += `
            <label class="warmup-checkbox">
                <input type="checkbox" 
                       data-week="${week}" 
                       data-exercise="${exercise}" 
                       data-set="warmup${index + 1}"
                       ${checkedAttr}
                       onchange="handleCheckboxChange(this)">
                <span class="warmup-label">${set}</span>
            </label>
        `;
    });
    
    checkboxes += '</div>';
    return checkboxes;
}

// 워밍업 텍스트 생성
function generateWarmupText(oneRepMax) {
    const warmup60 = roundToNearestPlate(oneRepMax * 0.60);
    const warmup80 = roundToNearestPlate(oneRepMax * 0.80);
    
    return `워밍업: 빈바×5 → ${warmup60}kg×5 → ${warmup80}kg×2`;
}

// 메인 세트 체크박스 HTML 생성
function generateSetCheckboxes(week, exercise, sets) {
    let checkboxes = '<div class="set-checkboxes">';
    for (let i = 1; i <= sets; i++) {
        const isChecked = loadCheckboxState(week, exercise, i);
        const checkedAttr = isChecked ? 'checked' : '';
        checkboxes += `
            <label class="set-checkbox">
                <input type="checkbox" 
                       data-week="${week}" 
                       data-exercise="${exercise}" 
                       data-set="${i}"
                       ${checkedAttr}
                       onchange="handleCheckboxChange(this)">
                <span class="checkmark"></span>
                <span class="set-label">${i}세트</span>
            </label>
        `;
    }
    checkboxes += '</div>';
    return checkboxes;
}

// 맥길풀업 15세트 체크박스 생성
function generateMcGillSetCheckboxes(week) {
    let checkboxes = '<div class="set-checkboxes">';
    for (let i = 1; i <= 15; i++) {
        const isChecked = loadCheckboxState(week, 'mcgill', i);
        const checkedAttr = isChecked ? 'checked' : '';
        checkboxes += `
            <label class="set-checkbox">
                <input type="checkbox" 
                       data-week="${week}" 
                       data-exercise="mcgill" 
                       data-set="${i}"
                       ${checkedAttr}
                       onchange="handleCheckboxChange(this)">
                <span class="checkmark"></span>
                <span class="set-label">${i}</span>
            </label>
        `;
    }
    checkboxes += '</div>';
    return checkboxes;
}

// 메인 리프트 무게 계산
function calculateMainLiftWeight(oneRM, intensity) {
    if (!oneRM || oneRM === 0) return 0;
    const targetWeight = oneRM * intensity;
    return roundToNearestPlate(targetWeight);
}

// 바벨불가리안스플릿스쿼트 자동증량
function calculateBulgarianWeight(startWeight, week) {
    if (!startWeight || startWeight === 0) return 0;
    const progressionWeeks = Math.floor((week - 1) / 3);
    return startWeight + (progressionWeeks * 2.5);
}

// 사이드레터럴레이즈 자동증량 (2kg 단위)
function calculateLateralWeight(startWeight, week) {
    if (!startWeight || startWeight === 0) return 0;
    const progressionWeeks = Math.floor((week - 1) / 4);
    const newWeight = startWeight + (progressionWeeks * 0.5);
    // 2kg 단위로 반올림 (덤벨 규격에 맞춤)
    return Math.round(newWeight / 2) * 2;
}

// 입력값 가져오기 (수정된 버전)
function getInputValues() {
    const squat = parseFloat(document.getElementById('squat-input')?.value) || 0;
    const bench = parseFloat(document.getElementById('bench-input')?.value) || 0;
    const deadlift = parseFloat(document.getElementById('deadlift-input')?.value) || 0;
    const ohp = parseFloat(document.getElementById('ohp-input')?.value) || 0;
    const mcgill = parseFloat(document.getElementById('mcgill-input')?.value) || 0;
    const bulgarian = parseFloat(document.getElementById('bulgarian-input')?.value) || 0;
    const lateral = parseFloat(document.getElementById('lateral-input')?.value) || 0;
    
    return { squat, bench, deadlift, ohp, mcgill, bulgarian, lateral };
}

// 맥길풀업 회수 진행
function getMcGillReps(week) {
    if (week <= 4) return '6-8회';
    if (week <= 8) return '8-10회';
    return '10-12회';
}

// 실패 대처방안 가이드 HTML 생성
function generateFailureGuide() {
    return `
        <div class="failure-guide card">
            <div class="card__body">
                <h3>🚨 무게 달성 실패 시 대처방안</h3>
                
                <div class="guide-grid">
                    <div class="guide-section">
                        <h4>💪 메인 리프트</h4>
                        <p class="exercise-types">스쿼트, 벤치프레스, 데드리프트, 오버헤드프레스</p>
                        <ul>
                            <li><strong>1-2회 실패:</strong> 다음주 같은 무게로 재시도 (세트수 -1)</li>
                            <li><strong>3세트 이상 실패:</strong> 무게를 -5kg 감량 후 진행</li>
                            <li><strong>연속 2주 실패:</strong> 무게를 -10kg 감량, 볼륨 증가 (세트+1)</li>
                        </ul>
                    </div>

                    <div class="guide-section">
                        <h4>⚡ 맥길 풀업</h4>
                        <ul>
                            <li><strong>목표 횟수 미달성:</strong> 다음주 같은 무게로 재시도</li>
                            <li><strong>연속 실패:</strong> 추가중량 -2.5kg 감량 또는 체중만으로 진행</li>
                            <li><strong>폭발적 동작 불가:</strong> 천천히 컨트롤하는 풀업으로 대체</li>
                        </ul>
                    </div>

                    <div class="guide-section">
                        <h4>🏋️ 바벨 불가리안 스플릿</h4>
                        <ul>
                            <li><strong>8회 미만:</strong> 다음주 무게 -2.5kg 감량</li>
                            <li><strong>연속 실패:</strong> 무게 유지, 횟수 줄여서 진행 (8회→6회)</li>
                            <li><strong>밸런스 문제:</strong> 맨몸으로 폼 재교정 후 진행</li>
                        </ul>
                    </div>

                    <div class="guide-section">
                        <h4>💎 사이드 레터럴 레이즈</h4>
                        <ul>
                            <li><strong>12회 미만:</strong> 다음주 같은 무게로 재시도</li>
                            <li><strong>폼 실패:</strong> 무게 -2kg 감량, 천천히 컨트롤</li>
                            <li><strong>연속 실패:</strong> 파샬렙 + 드랍셋으로 볼륨 보완</li>
                        </ul>
                    </div>
                </div>
            </div>
        </div>
    `;
}

// 표 생성 핸들러 (수정된 버전)
function handleGenerateTable() {
    console.log('handleGenerateTable 실행됨');
    
    const inputs = getInputValues();
    console.log('입력값:', inputs);

    // 유효성 검사 (수정된 버전)
    if (inputs.squat <= 0 || inputs.bench <= 0 || inputs.deadlift <= 0 || inputs.ohp <= 0) {
        alert('메인 리프트 4개 종목(스쿼트, 벤치프레스, 데드리프트, 오버헤드프레스)의 1RM을 모두 입력해주세요.');
        return;
    }

    if (inputs.bulgarian <= 0 || inputs.lateral <= 0) {
        alert('바벨불가리안스플릿스쿼트와 사이드레터럴레이즈의 시작 무게를 입력해주세요.');
        return;
    }

    // 입력 데이터 저장
    saveInputData(inputs);

    const tableContainer = document.getElementById('program-table-container');
    const tableDiv = document.getElementById('program-table');
    const routineInfo = document.getElementById('routine-info');

    if (!tableContainer || !tableDiv) {
        console.error('표 컨테이너를 찾을 수 없습니다');
        alert('표 생성에 필요한 요소를 찾을 수 없습니다.');
        return;
    }

    try {
        // 표 HTML 생성
        let tableHTML = '<div class="program-table"><table>';
        
        // 테이블 헤더
        tableHTML += `
            <thead>
                <tr>
                    <th>주차</th>
                    <th colspan="3">A 루틴 (주 2회)</th>
                    <th colspan="4">B 루틴 (주 1회)</th>
                </tr>
                <tr>
                    <th></th>
                    <th>스쿼트<br>(로우바)</th>
                    <th>벤치프레스</th>
                    <th>맥길풀업</th>
                    <th>데드리프트</th>
                    <th>오버헤드프레스</th>
                    <th>불가리안스플릿</th>
                    <th>사이드레터럴</th>
                </tr>
            </thead>
            <tbody>
        `;

        // 각 주차별 행 생성
        programData.weeks.forEach(week => {
            // 메인 리프트 무게 계산
            const squatWeight = calculateMainLiftWeight(inputs.squat, week.intensity);
            const benchWeight = calculateMainLiftWeight(inputs.bench, week.intensity);
            const deadliftWeight = calculateMainLiftWeight(inputs.deadlift, week.intensity);
            const ohpWeight = calculateMainLiftWeight(inputs.ohp, week.intensity);
            
            // 자동증량 무게 계산
            const bulgarianWeight = calculateBulgarianWeight(inputs.bulgarian, week.week);
            const lateralWeight = calculateLateralWeight(inputs.lateral, week.week);
            
            // 맥길풀업 표시
            const mcgillDisplay = inputs.mcgill > 0 ? `체중+${inputs.mcgill}kg` : '체중';
            const mcgillReps = getMcGillReps(week.week);
            
            // 워밍업 텍스트 생성
            const squatWarmup = generateWarmupText(squatWeight);
            const benchWarmup = generateWarmupText(benchWeight);
            const deadliftWarmup = generateWarmupText(deadliftWeight);
            const ohpWarmup = generateWarmupText(ohpWeight);

            // 진행 노트
            const bulgarianNote = (week.week % 3 === 1 && week.week > 1) ? 
                '<span class="progression-note">↗️ +2.5kg 증량</span>' : '';
            const lateralNote = (week.week % 4 === 1 && week.week > 1) ? 
                '<span class="progression-note">↗️ +0.5kg 증량</span>' : '';

            tableHTML += `
                <tr>
                    <td class="week-cell">
                        <strong>${week.week}주차</strong><br>
                        <small>${week.phase}</small>
                    </td>
                    <td class="routine-a main-lift-cell">
                        <div class="weight-value">${squatWeight}kg</div>
                        <span class="sets-reps">${week.sets}세트 × ${week.reps}회</span>
                        <span class="rest-time">💪 휴식: ${restTimes.mainLift}</span>
                        <span class="warmup-sets">${squatWarmup}</span>
                        <span class="warmup-sets">워밍업 휴식: ${restTimes.mainLiftWarmup}</span>
                        ${generateWarmupCheckboxes(week.week, 'squat')}
                        ${generateSetCheckboxes(week.week, 'squat', week.sets)}
                    </td>
                    <td class="routine-a main-lift-cell">
                        <div class="weight-value">${benchWeight}kg</div>
                        <span class="sets-reps">${week.sets}세트 × ${week.reps}회</span>
                        <span class="rest-time">💪 휴식: ${restTimes.mainLift}</span>
                        <span class="warmup-sets">${benchWarmup}</span>
                        <span class="warmup-sets">워밍업 휴식: ${restTimes.mainLiftWarmup}</span>
                        ${generateWarmupCheckboxes(week.week, 'bench')}
                        ${generateSetCheckboxes(week.week, 'bench', week.sets)}
                    </td>
                    <td class="routine-a">
                        <div class="weight-value">${mcgillDisplay}</div>
                        <span class="sets-reps">${mcgillReps} (1-2회씩)</span>
                        <span class="rest-time">⚡ 휴식: ${restTimes.mcgill}</span>
                        ${generateMcGillSetCheckboxes(week.week)}
                    </td>
                    <td class="routine-b main-lift-cell">
                        <div class="weight-value">${deadliftWeight}kg</div>
                        <span class="sets-reps">${week.sets}세트 × ${week.reps}회</span>
                        <span class="rest-time">💪 휴식: ${restTimes.mainLift}</span>
                        <span class="warmup-sets">${deadliftWarmup}</span>
                        <span class="warmup-sets">워밍업 휴식: ${restTimes.mainLiftWarmup}</span>
                        ${generateWarmupCheckboxes(week.week, 'deadlift')}
                        ${generateSetCheckboxes(week.week, 'deadlift', week.sets)}
                    </td>
                    <td class="routine-b main-lift-cell">
                        <div class="weight-value">${ohpWeight}kg</div>
                        <span class="sets-reps">${week.sets}세트 × ${week.reps}회</span>
                        <span class="rest-time">💪 휴식: ${restTimes.mainLift}</span>
                        <span class="warmup-sets">${ohpWarmup}</span>
                        <span class="warmup-sets">워밍업 휴식: ${restTimes.mainLiftWarmup}</span>
                        ${generateWarmupCheckboxes(week.week, 'ohp')}
                        ${generateSetCheckboxes(week.week, 'ohp', week.sets)}
                    </td>
                    <td class="routine-b">
                        <div class="weight-value">${bulgarianWeight}kg</div>
                        <span class="sets-reps">3세트 × 8-12회</span>
                        <span class="rest-time">🏋️ 휴식: ${restTimes.bulgarian}</span>
                        ${bulgarianNote}
                        ${generateSetCheckboxes(week.week, 'bulgarian', 3)}
                    </td>
                    <td class="routine-b">
                        <div class="weight-value">${lateralWeight}kg</div>
                        <span class="sets-reps">3세트 × 12-15회</span>
                        <span class="rest-time">💎 휴식: ${restTimes.lateral}</span>
                        ${lateralNote}
                        ${generateSetCheckboxes(week.week, 'lateral', 3)}
                    </td>
                </tr>
            `;
        });

        tableHTML += '</tbody></table></div>';
        
        // 차기 사이클 예상치 계산 및 추가
        const nextCycle = calculateNextCycleValues(inputs);

        tableHTML += `
            <div class="next-cycle-section">
                <h3>🚀 12주 완주 후 차기 사이클 예상치</h3>
                <p class="cycle-note">12주차 무게로 성공적으로 완주했을 때 추천하는 다음 사이클 시작 무게입니다.</p>
                
                <div class="next-cycle-grid">
                    <div class="next-cycle-card main-lift">
                        <h4>💪 메인 리프트 예상 1RM</h4>
                        <div class="next-weights">
                            <div class="weight-item">
                                <span class="exercise-name">스쿼트</span>
                                <span class="next-weight">${nextCycle.squat}kg</span>
                                <span class="increase">+${(nextCycle.squat - inputs.squat).toFixed(1)}kg</span>
                            </div>
                            <div class="weight-item">
                                <span class="exercise-name">벤치프레스</span>
                                <span class="next-weight">${nextCycle.bench}kg</span>
                                <span class="increase">+${(nextCycle.bench - inputs.bench).toFixed(1)}kg</span>
                            </div>
                            <div class="weight-item">
                                <span class="exercise-name">데드리프트</span>
                                <span class="next-weight">${nextCycle.deadlift}kg</span>
                                <span class="increase">+${(nextCycle.deadlift - inputs.deadlift).toFixed(1)}kg</span>
                            </div>
                            <div class="weight-item">
                                <span class="exercise-name">오버헤드프레스</span>
                                <span class="next-weight">${nextCycle.ohp}kg</span>
                                <span class="increase">+${(nextCycle.ohp - inputs.ohp).toFixed(1)}kg</span>
                            </div>
                        </div>
                    </div>
                    
                    <div class="next-cycle-card accessory">
                        <h4>🏋️ 보조운동 추천 시작 무게</h4>
                        <div class="next-weights">
                            <div class="weight-item">
                                <span class="exercise-name">맥길풀업</span>
                                <span class="next-weight">+${nextCycle.mcgill}kg</span>
                                <span class="increase">+${(nextCycle.mcgill - inputs.mcgill).toFixed(1)}kg</span>
                            </div>
                            <div class="weight-item">
                                <span class="exercise-name">불가리안스플릿</span>
                                <span class="next-weight">${nextCycle.bulgarian}kg</span>
                                <span class="increase">+${(nextCycle.bulgarian - inputs.bulgarian).toFixed(1)}kg</span>
                            </div>
                            <div class="weight-item">
                                <span class="exercise-name">사이드레터럴</span>
                                <span class="next-weight">${nextCycle.lateral}kg</span>
                                <span class="increase">+${(nextCycle.lateral - inputs.lateral).toFixed(1)}kg</span>
                            </div>
                        </div>
                    </div>
                </div>
                
                <div class="cycle-tips">
                    <h5>📝 차기 사이클 팁</h5>
                    <ul>
                        <li>12주차를 90% 이상 성공율로 완주했다면 예상 1RM 사용</li>
                        <li>어려웠다면 현재 1RM에서 2.5-5kg만 증가</li>
                        <li>보조운동은 점진적으로 증가시키세요</li>
                        <li>충분한 휴식(1-2주) 후 새 사이클을 시작하세요</li>
                    </ul>
                </div>
            </div>
        `;
        
        // 프로그레션 규칙 추가
        tableHTML += `
            <div class="card" style="margin-top: var(--space-24);">
                <div class="card__body">
                    <h3>프로그레션 규칙 & 휴식시간</h3>
                    <ul style="margin: 0; padding-left: var(--space-20);">
                        <li><strong>메인 리프트:</strong> 1.25kg 단위 스트렝스 프로그레션 (휴식: 3-5분)</li>
                        <li><strong>최적화된 워밍업:</strong> 빈바×5회→60%×5회→80%×2회 (휴식: 1-2분)</li>
                        <li><strong>불가리안스플릿:</strong> 매 3주마다 2.5kg 증량 (휴식: 90초-2분)</li>
                        <li><strong>사이드레터럴:</strong> 매 4주마다 0.5kg 증량, 2kg 단위 (휴식: 60-90초)</li>
                        <li><strong>맥길풀업:</strong> 15세트 체크박스, 회수 점진적 증가 (휴식: 10-20초)</li>
                        <li><strong>데이터 보존:</strong> 입력값과 체크박스 상태 자동 저장</li>
                    </ul>
                </div>
            </div>
        `;

        // 실패 대처방안 가이드 추가
        tableHTML += generateFailureGuide();
        
        // DOM 업데이트
        tableDiv.innerHTML = tableHTML;
        tableContainer.classList.remove('hidden');
        if (routineInfo) {
            routineInfo.classList.remove('hidden');
        }
        
        console.log('표 생성 완료');

        // 표로 스크롤
        setTimeout(() => {
            tableContainer.scrollIntoView({ 
                behavior: 'smooth',
                block: 'start'
            });
        }, 100);

        // 성공 피드백
        const generateBtn = document.getElementById('generate-btn');
        if (generateBtn) {
            const originalText = generateBtn.textContent;
            
            generateBtn.textContent = '✅ 12주 프로그램 생성 완료!';
            generateBtn.style.background = 'var(--color-success)';
            
            setTimeout(() => {
                generateBtn.textContent = originalText;
                generateBtn.style.background = '';
            }, 3000);
        }
        
    } catch (error) {
        console.error('표 생성 중 오류 발생:', error);
        alert('표 생성 중 오류가 발생했습니다: ' + error.message);
    }
}

// 입력 유효성 검사 (수정된 버전)
function validateInputs() {
    const inputs = getInputValues();
    const generateBtn = document.getElementById('generate-btn');
    
    if (generateBtn) {
        const hasMainLifts = inputs.squat > 0 && inputs.bench > 0 && inputs.deadlift > 0 && inputs.ohp > 0;
        const hasAccessories = inputs.bulgarian > 0 && inputs.lateral > 0;
        const isValid = hasMainLifts && hasAccessories;
        
        generateBtn.disabled = !isValid;
        
        if (!hasMainLifts) {
            generateBtn.textContent = '메인 리프트 4개를 입력하세요';
        } else if (!hasAccessories) {
            generateBtn.textContent = '보조운동 무게를 입력하세요';
        } else {
            generateBtn.textContent = '12주 프로그램 생성하기';
        }
    }
}

// 입력값 자동 저장
function autoSaveInputs() {
    const currentData = getInputValues();
    saveInputData(currentData);
}

// DOM 로드 후 초기화
document.addEventListener('DOMContentLoaded', function() {
    console.log('DOM 로드 완료 - PWA 스트렝스 프로그램 초기화');
    
    // 저장된 입력 데이터 로드
    const savedInputs = loadInputData();
    console.log('저장된 입력 데이터:', savedInputs);
    
    Object.keys(savedInputs).forEach(key => {
        const inputId = key + '-input';
        const input = document.getElementById(inputId);
        if (input && savedInputs[key]) {
            input.value = savedInputs[key];
        }
    });
    
    // 입력 필드 이벤트 리스너
    const inputIds = [
        'squat-input', 'bench-input', 'deadlift-input', 'ohp-input', 
        'mcgill-input', 'bulgarian-input', 'lateral-input'
    ];
    
    inputIds.forEach(id => {
        const input = document.getElementById(id);
        if (input) {
            input.addEventListener('input', function() {
                setTimeout(validateInputs, 50); // 약간의 지연 후 검증
            });
            input.addEventListener('change', function() {
                setTimeout(validateInputs, 50);
                autoSaveInputs();
            });
            input.addEventListener('blur', autoSaveInputs);
        }
    });
    
    // 초기 유효성 검사 (지연 실행)
    setTimeout(validateInputs, 100);
    
    // PWA 설치 프롬프트 처리
    let deferredPrompt;
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();
        deferredPrompt = e;
        console.log('PWA 설치 가능');
    });
    
    console.log('PWA 스트렝스 프로그램 초기화 완료');
});

// Enter 키로 표 생성
document.addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        const generateBtn = document.getElementById('generate-btn');
        if (generateBtn && !generateBtn.disabled) {
            handleGenerateTable();
        }
    }
});

// 전역 함수로 노출
window.handleGenerateTable = handleGenerateTable;
window.handleCheckboxChange = handleCheckboxChange;