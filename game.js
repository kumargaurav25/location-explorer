
const svg = d3.select("#map");

const width = 960;
const height = 600;

let projection = d3.geoAlbers();
const path = d3.geoPath(projection);

const TOTAL_QUESTIONS = 10;

let currentCountry = "usa";
let loading = false;

const countrySelector = document.getElementById("country");

const countryConfig = {
    usa: {
        name: "USA",
        map: "data/us-states.json",
        cities: "data/cities.json",
        landmarks: "data/landmarks.json",
        projection: () => d3.geoAlbers()
    },

    india: {
        name: "India",
        map: "data/india-states-simple.json",
        cities: "data/india-cities.json",
        landmarks: "data/india-landmarks.json",
        projection: () => d3.geoMercator()
    }
};

// Indian union territory LGD codes
const indiaUnionTerritories = [
    1, 4, 7, 31, 34, 35, 37, 38
];

const summaryElement =
    document.getElementById("game-summary");


const levelConfig = {

    1: {
        name: "Beginner",
        states: 6,
        cities: 3,
        landmarks: 1,
        fullScoreRadius: 100
    },

    2: {
        name: "Explorer",
        states: 5,
        cities: 3,
        landmarks: 2,
        fullScoreRadius: 75
    },

    3: {
        name: "Adventurer",
        states: 4,
        cities: 4,
        landmarks: 2,
        fullScoreRadius: 75
    },

    4: {
        name: "Expert",
        states: 3,
        cities: 4,
        landmarks: 3,
        fullScoreRadius: 60
    },

    5: {
        name: "Master",
        states: 2,
        cities: 4,
        landmarks: 4,
        fullScoreRadius: 50
    }
};

const PASSING_SCORE = 500;
const MAX_LEVEL = 5;

let currentLevel = 1;

const levelPanel =
    document.getElementById("level-panel");

const levelSelector =
    document.getElementById("level-selector");

const levelProgress =
    document.getElementById("level-progress");

const levelDescription =
    document.getElementById("level-description");

// Game state
let allCities = [];
let allStates = [];
let allLandmarks = [];
let questions = [];
let currentQuestion = 0;
let totalScore = 0;
let answered = false;
let gameFinished = false;
let gameResults = [];
let currentMode = "play";
let studyCategory = "state";

// HTML elements
const questionElement = document.getElementById("question");
const progressElement = document.getElementById("progress");
const scoreElement = document.getElementById("score");
const resultElement = document.getElementById("coordinates");
const instructions = document.getElementById("instructions");
const nextButton = document.getElementById("next-button");
const restartButton = document.getElementById("restart-button");
const reviewControls =
    document.getElementById("review-controls");

const backToSummaryButton =
    document.getElementById("back-to-summary");

const playModeButton =
    document.getElementById("play-mode-button");

const learnModeButton =
    document.getElementById("learn-mode-button");

const learnControls =
    document.getElementById("learn-controls");

const gameStats =
    document.querySelector(".game-stats");

const nextLevelButton =
    document.getElementById("next-level-button");
    

// Calculate distance in miles
function calculateDistance(lat1, lon1, lat2, lon2) {

    const R = 3958.8;
    const toRadians = degrees => degrees * Math.PI / 180;

    const dLat = toRadians(lat2 - lat1);
    const dLon = toRadians(lon2 - lon1);

    const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(toRadians(lat1)) *
        Math.cos(toRadians(lat2)) *
        Math.sin(dLon / 2) ** 2;

    return R * 2 * Math.asin(Math.sqrt(Math.min(1, a)));
}


// City scoring

function calculateScore(distance) {

    if (distance <= 75) return 100;
    if (distance <= 100) return 90;
    if (distance <= 150) return 80;
    if (distance <= 200) return 70;
    if (distance <= 300) return 50;
    if (distance <= 500) return 30;
    if (distance <= 750) return 10;

    return 0;
}



// Start a new game

function startGame() {
    const config = levelConfig[currentLevel];  
    levelPanel.open = false;

    nextLevelButton.hidden = true;
    restartButton.textContent = "Play Again";

    // Select 3 random states
    const stateQuestions = d3.shuffle(
        allStates.filter(state => state.eligible)
    )
        .slice(0, config.states)
        .map(state => ({
            type: "state",
            name: state.properties.name,
            id: state.id
        }));

    // Select 4 familiar cities
    const cityQuestions = d3.shuffle(allCities.slice(0, 30))
        .slice(0, config.cities)
        .map(city => ({
            ...city,
            type: "city"
        }));


    // Select 3 random landmarks
    const landmarkQuestions = d3.shuffle([...allLandmarks])
        .slice(0, config.landmarks)
        .map(landmark => ({
            ...landmark,
            type: "landmark"
        }));

    // Combine and shuffle all 10 questions
    questions = d3.shuffle([
        ...stateQuestions,
        ...cityQuestions,
        ...landmarkQuestions
    ]);

    currentQuestion = 0;
    totalScore = 0;
    gameResults = [];
    answered = false;
    gameFinished = false;

    restartButton.hidden = true;

    summaryElement.hidden = true;
    summaryElement.innerHTML = "";

    svg.node().removeAttribute("hidden");

    showQuestion();
    reviewControls.hidden = true;
}


// Clear previous answer
function clearMap() {

    svg.selectAll(".game-result").remove();

    svg.selectAll(".state")
        .style("fill", null);
}


// Display current question
function showQuestion() {

    answered = false;

    clearMap();

    const question = questions[currentQuestion];

    questionElement.textContent =
        `Where is ${question.name}?`;

    progressElement.textContent =
        `Question ${currentQuestion + 1} of ${TOTAL_QUESTIONS}`;

    scoreElement.textContent =
        `Score: ${totalScore}`;

    
if (question.type === "state") {

    instructions.textContent =
        "Find the State — click inside the correct state.";

} else if (question.type === "landmark") {

    instructions.textContent =
        "Find the Landmark — click on its location.";

} else {

    instructions.textContent =
        "Find the City — click on the city's location.";
}


    resultElement.textContent = "";

    nextButton.hidden = true;

    svg.style("cursor", "crosshair");
    requestAnimationFrame(fitMapToScreen);
}


// Draw a city marker
function drawMarker(x, y, color) {

    svg.append("circle")
        .attr("class", "game-result")
        .attr("cx", x)
        .attr("cy", y)
        .attr("r", 7)
        .attr("fill", color)
        .attr("stroke", "white")
        .attr("stroke-width", 2)
        .attr("pointer-events", "none");
}


// Handle state questions
function handleStateGuess(event, question) {

    // Ignore clicks outside state boundaries
    if (!event.target.classList.contains("state")) {
        return;
    }

    const selectedState = d3.select(event.target).datum();

    answered = true;

    const correct =
        selectedState.id === question.id;

    const points = correct ? 100 : 0;

    // Highlight the selected state
    if (!correct) {
        svg.selectAll(".state")
            .filter(d => d.id === selectedState.id)
            .style("fill", "#ef7777");
    }

    // Highlight the correct state
    svg.selectAll(".state")
        .filter(d => d.id === question.id)
        .style("fill", "#65b87a");

    if (correct) {

        resultElement.textContent =
            `Correct! That's ${question.name}. +100 points`;

    } else {

        resultElement.textContent =
            `You selected ${selectedState.properties.name}. ` +
            `Correct answer: ${question.name}. +0 points`;
    }

    instructions.textContent =
        correct
            ? "Green: Correct state"
            : "Red: Your guess | Green: Correct state";
    gameResults.push({
        name: question.name,
        type: "state",
        id: question.id,
        correct: correct,
        guessed: selectedState.properties.name,
        points: points
    });
    completeAnswer(points);
}


// Handle city questions
function handleCityGuess(event, question) {

    const [x, y] = d3.pointer(event, svg.node());

    if (x < 0 || x > width || y < 0 || y > height) {
        return;
    }

    const [longitude, latitude] =
        projection.invert([x, y]);

    const [actualX, actualY] = projection([
        question.longitude,
        question.latitude
    ]);

    answered = true;

    const distance = calculateDistance(
        latitude,
        longitude,
        question.latitude,
        question.longitude
    );

    const points = calculateScore(distance);

    // Connecting line
    svg.append("line")
        .attr("class", "game-result")
        .attr("x1", x)
        .attr("y1", y)
        .attr("x2", actualX)
        .attr("y2", actualY)
        .attr("stroke", "#526579")
        .attr("stroke-width", 2)
        .attr("stroke-dasharray", "6,4")
        .attr("pointer-events", "none");

    // Player and actual location
    drawMarker(x, y, "red");
    drawMarker(actualX, actualY, "green");

    // City label
    svg.append("text")
        .attr("class", "game-result")
        .attr("x", actualX > 750 ? actualX - 12 : actualX + 12)
        .attr("y", actualY - 10)
        .attr("text-anchor", actualX > 750 ? "end" : "start")
        .attr("font-size", "15px")
        .attr("font-weight", "bold")
        .attr("fill", "green")
        .attr("pointer-events", "none")
        .text(`${question.name}, ${question.state}`);

    let feedback;

    if (points === 100) {
        feedback = "🎯 Excellent!";
    } else if (points >= 80) {
        feedback = "👏 Very close!";
    } else if (points >= 50) {
        feedback = "👍 Good attempt!";
    } else if (points > 0) {
        feedback = "🧭 Keep exploring!";
    } else {
        feedback = "🌍 A new place to learn!";
    }

    resultElement.textContent =
        `${feedback} ${Math.round(distance)} miles away. ` +
        `+${points} points`;

    instructions.textContent =
        "Red: Your guess | Green: Actual location";
    gameResults.push({
        name: question.name,
        type: question.type,
        location: question.state,
        latitude: question.latitude,
        longitude: question.longitude,
        distance: Math.round(distance),
        correct: points === 100,
        points: points
    });
    completeAnswer(points);
}


// Update score after answering
function completeAnswer(points) {

    totalScore += points;

    scoreElement.textContent =
        `Score: ${totalScore}`;

    nextButton.textContent =
        currentQuestion === TOTAL_QUESTIONS - 1
            ? "See Results"
            : "Next Question";

    nextButton.hidden = false;

    svg.style("cursor", "default");
    requestAnimationFrame(fitMapToScreen);
}


// Route the guess based on question type
function handleGuess(event) {

    if (loading || answered || gameFinished) {
        return;
    }

    if (currentMode === "learn") {
    handleStudyClick(event);
    return;
    }

    const question = questions[currentQuestion];

    if (question.type === "state") {

        handleStateGuess(event, question);

    } else {

        handleCityGuess(event, question);
    }
}


// Move to next question
function nextQuestion() {

    if (!answered || gameFinished) {
        return;
    }

    currentQuestion++;

    if (currentQuestion >= TOTAL_QUESTIONS) {

        finishGame();

    } else {

        showQuestion();
    }
}


function showGameSummary() {

    const categories = [
        { type: "state", label: "States" },
        { type: "city", label: "Cities" },
        { type: "landmark", label: "Landmarks" }
    ];

    const categoryResults = categories.map(category => {

        const answers = gameResults.filter(
            result => result.type === category.type
        );

        const points = answers.reduce(
            (sum, result) => sum + result.points, 0
        );

        const maximum = answers.length * 100;

        return {
            label: category.label,
            points: points,
            maximum: maximum,
            percentage: maximum
                ? Math.round(points / maximum * 100)
                : 0
        };

    }).filter(category => category.maximum > 0);

    const maximumScore = gameResults.length * 100;

    const percentage = maximumScore
        ? Math.round(totalScore / maximumScore * 100)
        : 0;

    const perfectAnswers = gameResults.filter(
        result => result.points === 100
    ).length;

    // Choose an encouraging message
    let title;

    if (percentage >= 90) {
        title = "Outstanding, Explorer!";
    } else if (percentage >= 75) {
        title = "Excellent Work!";
    } else if (percentage >= 50) {
        title = "Well Done, Explorer!";
    } else {
        title = "Keep Exploring!";
    }

    const passed = totalScore >= PASSING_SCORE;

    let levelMessage;

    if (passed && currentLevel === MAX_LEVEL) {

        levelMessage =
            "🏆 Congratulations! You completed all five levels!";

    } else if (passed) {

        levelMessage =
            `🎉 Level ${currentLevel} completed! ` +
            `Level ${currentLevel + 1} is unlocked.`;

    } else {

        levelMessage =
            `You need ${PASSING_SCORE - totalScore} ` +
            `more points to pass this level. ` +
            `Practice and try again!`;
    }

    // Escape values before inserting into HTML
    const escapeHTML = value =>
        String(value ?? "").replace(/[&<>"']/g, char => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[char]);

    // Category performance bars
    const categoryHTML = categoryResults.map(category => `
        <div class="category-result">
            <div class="category-heading">
                <span>${category.label}</span>
                <span>
                    ${category.points}/${category.maximum}
                    (${category.percentage}%)
                </span>
            </div>

            <div class="category-bar">
                <div class="category-fill"
                     style="width: ${category.percentage}%">
                </div>
            </div>
        </div>
    `).join("");

    // Individual question results
    const answersHTML = gameResults.map((result, index) => {

        let feedback;

        if (result.type === "state") {
            feedback = result.correct
                ? "Correct"
                : `Selected ${result.guessed}`;
        } else {
            feedback = `${result.distance} mi away`;
        }

        const pointsClass =
            result.points === 100 ? "points-good" :
            result.points >= 50 ? "points-average" :
            "points-low";

        return `
            <tr>
                <td>
                    <button class="review-link"
                            data-review-index="${index}">
                        ${escapeHTML(result.name)}
                    </button>
                    ${result.location
                        ? `<br><small>${escapeHTML(result.location)}</small>`
                        : ""}
                </td>
                <td>${escapeHTML(feedback)}</td>
                <td class="${pointsClass}">
                    ${result.points}/100
                </td>
            </tr>
        `;

    }).join("");

    // Find weakest category
    const weakest = [...categoryResults].sort(
        (a, b) => a.percentage - b.percentage
    )[0];

    // Build summary
    summaryElement.innerHTML = `

        <div class="summary-header">

            <h2>${title}</h2>

            <div class="summary-score">
                ${totalScore} / ${maximumScore}
            </div>

            <div class="summary-subtitle">
                ${percentage}% of maximum score
            </div>

            <p>
                ${perfectAnswers} out of
                ${gameResults.length} full-point answers
            </p>

        </div>

        <div class="level-result ${passed ? "level-passed" : "level-retry"}">
            <strong>
                Level ${currentLevel} —
                ${levelConfig[currentLevel].name}
            </strong>

            <p>${levelMessage}</p>
        </div>

        <h3>Your Performance</h3>

        ${categoryHTML}

        <h3>Review Your Answers</h3>

        <table class="summary-table">

            <thead>
                <tr>
                    <th>Location</th>
                    <th>Result</th>
                    <th>Points</th>
                </tr>
            </thead>

            <tbody>
                ${answersHTML}
            </tbody>

        </table>

        <div class="practice-note">
            ${weakest && weakest.percentage < 100
                ? `<strong>Learning Tip</strong><br>
                   Focus on ${weakest.label.toLowerCase()}
                   to improve your next score.`
                : `<strong>Fantastic performance!</strong><br>
                   Keep exploring and challenge yourself again.`
            }
        </div>
    `;

    summaryElement.hidden = false;
    summaryElement.querySelectorAll(".review-link")
        .forEach(button => {

            button.addEventListener("click", () => {

                const index = Number(
                    button.dataset.reviewIndex
                );

                reviewLocation(index);
            });
        });
}

function reviewLocation(index) {

    const result = gameResults[index];

    nextLevelButton.hidden = true;

    if (!result || !gameFinished) {
        return;
    }

    clearMap();

    // Hide summary and show map
    summaryElement.hidden = true;
    svg.node().removeAttribute("hidden");

    reviewControls.hidden = false;

    nextButton.hidden = true;
    restartButton.hidden = true;

    questionElement.textContent =
        `Explore ${result.name}`;

    // Review a state
    if (result.type === "state") {

        svg.selectAll(".state")
            .filter(d => d.id === result.id)
            .style("fill", "#65b87a");

        instructions.textContent =
            `The highlighted region is ${result.name}.`;

        resultElement.textContent =
            result.correct
                ? "You identified this state correctly!"
                : `You selected ${result.guessed}.`;

    } else {

        // Review a city or landmark
        const [x, y] = projection([
            result.longitude,
            result.latitude
        ]);

        drawMarker(x, y, "green");

        svg.append("text")
            .attr("class", "game-result")
            .attr("x", x > 750 ? x - 12 : x + 12)
            .attr("y", y - 10)
            .attr("text-anchor", x > 750 ? "end" : "start")
            .attr("font-size", "15px")
            .attr("font-weight", "bold")
            .attr("fill", "green")
            .attr("pointer-events", "none")
            .text(result.name);

        instructions.textContent =
            `${result.name}, ${result.location}`;

        resultElement.textContent =
            `Your original guess was ${result.distance} miles away.`;
    }

    svg.style("cursor", "default");
    requestAnimationFrame(fitMapToScreen);
}


function returnToSummary() {

    reviewControls.hidden = true;

    finishGame();
}


// Final results

function finishGame() {

    gameFinished = true;
    saveLevelResult(
        currentCountry,
        currentLevel,
        totalScore
    );

    renderLevelSelector();

    levelPanel.open = true;

    clearMap();

    questionElement.textContent = "Game Summary";

    progressElement.textContent =
        `${gameResults.length} of ${TOTAL_QUESTIONS} completed`;

    instructions.textContent =
        `${countryConfig[currentCountry].name} Edition`;

    resultElement.textContent = "";

    // Hide the map
    svg.node().setAttribute("hidden", "");

    // Display the results
    showGameSummary();

    nextButton.hidden = true;
    restartButton.hidden = false;
    
    const passed = totalScore >= PASSING_SCORE;

    nextLevelButton.hidden =
        !passed || currentLevel >= MAX_LEVEL;

    restartButton.textContent = passed
        ? "Play Again"
        : "Retry Level";

}



// Load map and city data

// Normalize India map features for our game engine
function normalizeIndiaFeature(feature, index) {

    const code = Number(feature.properties.State_LGD);

    const name = feature.properties.STATE_C
        .toLowerCase()
        .replace(/\b\w/g, letter => letter.toUpperCase());

    return {
        ...feature,

        // Disputed regions share code 0,
        // so give each a separate identifier.
        id: code === 0 ? `disputed-${index}` : String(code),

        properties: {
            ...feature.properties,
            name: name
        },

        eligible:
            code !== 0 &&
            !indiaUnionTerritories.includes(code)
    };
}


// Ensure polygon winding is compatible with D3
function normalizeGeometry(feature) {

    const geometry = feature.geometry;

    function fixPolygon(coordinates) {

        const polygon = {
            type: "Polygon",
            coordinates: coordinates
        };

        if (d3.geoArea(polygon) > 2 * Math.PI) {
            return coordinates.map(ring =>
                [...ring].reverse()
            );
        }

        return coordinates;
    }

    if (geometry.type === "Polygon") {

        geometry.coordinates =
            fixPolygon(geometry.coordinates);

    } else if (geometry.type === "MultiPolygon") {

        geometry.coordinates =
            geometry.coordinates.map(fixPolygon);
    }

    return feature;
}


function clearStudyMap() {

    svg.selectAll(".study-item").remove();

    clearMap();
}


// Switch between Play and Learn
function switchMode(mode) {

    if (loading || currentMode === mode) {
        return;
    }

    currentMode = mode;
    levelPanel.hidden = mode === "learn";

    playModeButton.classList.toggle(
        "active-mode", mode === "play"
    );

    learnModeButton.classList.toggle(
        "active-mode", mode === "learn"
    );

    clearStudyMap();

    summaryElement.hidden = true;
    reviewControls.hidden = true;

    svg.node().removeAttribute("hidden");

    if (mode === "learn") {

        learnControls.hidden = false;
        gameStats.hidden = true;

        showStudyMap();

    } else {

        learnControls.hidden = true;
        gameStats.hidden = false;

        startGame();
    }
}


// Display the selected learning category
function showStudyMap() {

    clearStudyMap();

    nextLevelButton.hidden = true;

    nextButton.hidden = true;
    restartButton.hidden = true;

    resultElement.textContent = "";

    svg.style("cursor", "pointer");

    learnControls.querySelectorAll("button")
        .forEach(button => {

            button.classList.toggle(
                "active-mode",
                button.dataset.category === studyCategory
            );
        });

    if (studyCategory === "state") {

        showStudyStates();

    } else {

        showStudyLocations();
    }
    requestAnimationFrame(fitMapToScreen);
}


// Display labeled states
function showStudyStates() {

    questionElement.textContent = "Explore States";

    instructions.textContent =
        "Click any state to learn its name.";

    svg.selectAll(".study-label")
        .data(allStates.filter(state => state.eligible))
        .join("text")
        .attr("class", "study-item study-label")
        .attr("x", state => path.centroid(state)[0])
        .attr("y", state => path.centroid(state)[1])
        .style("font-size", state => {
            const area = path.area(state);

            if (area < 500) return "7px";
            if (area < 1800) return "9px";
            return "12px";
        })
        .text(state => state.properties.name);
}


// Display cities or landmarks
function showStudyLocations() {

    const isCity = studyCategory === "city";

    const locations = isCity
        ? allCities.slice(0, 30)
        : allLandmarks;

    questionElement.textContent =
        isCity ? "Explore Cities" : "Explore Landmarks";

    instructions.textContent =
        "Click any marker to discover the location.";

    svg.selectAll(".study-marker")
        .data(locations)
        .join("circle")
        .attr("class", "study-item study-marker")
        .attr("cx", location =>
            projection([
                location.longitude,
                location.latitude
            ])[0]
        )
        .attr("cy", location =>
            projection([
                location.longitude,
                location.latitude
            ])[1]
        )
        .attr("r", 5)
        .attr("fill", isCity ? "#2563a6" : "#d97706")
        .append("title")
        .text(location => location.name);
}


// Handle clicks in Learn Mode
function handleStudyClick(event) {

    if (loading) {
        return;
    }

    if (studyCategory === "state") {

        if (!event.target.classList.contains("state")) {
            return;
        }

        const state = d3.select(event.target).datum();

        svg.selectAll(".state")
            .style("fill", null);

        d3.select(event.target)
            .style("fill", "#65b87a");

        resultElement.textContent =
            state.properties.name;

    } else {

        if (!event.target.classList.contains("study-marker")) {
            return;
        }

        const location = d3.select(event.target).datum();

        svg.selectAll(".study-selection").remove();

        const [x, y] = projection([
            location.longitude,
            location.latitude
        ]);

        svg.append("text")
            .attr("class", "study-item study-selection")
            .attr("x", x > 750 ? x - 12 : x + 12)
            .attr("y", y - 12)
            .attr("text-anchor", x > 750 ? "end" : "start")
            .attr("font-size", "16px")
            .attr("font-weight", "bold")
            .attr("fill", "#16324f")
            .attr("pointer-events", "none")
            .attr("paint-order", "stroke")
            .attr("stroke", "white")
            .attr("stroke-width", 3)
            .text(location.name);

        resultElement.textContent =
            `${location.name}, ${location.state}`;
    }
}


const PROGRESS_KEY = "locationExplorerProgress";

function getProgress() {

    try {

        return JSON.parse(
            localStorage.getItem(PROGRESS_KEY)
        ) || {};

    } catch (error) {

        console.warn("Unable to read progress", error);

        return {};
    }
}


function getCountryProgress(country = currentCountry) {

    const progress = getProgress();

    return progress[country] || {
        unlockedLevel: 1,
        completedLevels: [],
        bestScores: {}
    };
}


function saveLevelResult(country, level, score) {

    const progress = getProgress();

    const countryProgress =
        getCountryProgress(country);

    const previousBest =
        countryProgress.bestScores[level] || 0;

    countryProgress.bestScores[level] =
        Math.max(previousBest, score);

    if (score >= PASSING_SCORE) {

        if (!countryProgress.completedLevels.includes(level)) {

            countryProgress.completedLevels.push(level);

            countryProgress.completedLevels.sort(
                (a, b) => a - b
            );
        }

        countryProgress.unlockedLevel = Math.min(
            MAX_LEVEL,
            Math.max(
                countryProgress.unlockedLevel,
                level + 1
            )
        );
    }

    progress[country] = countryProgress;

    try {

        localStorage.setItem(
            PROGRESS_KEY,
            JSON.stringify(progress)
        );

    } catch (error) {

        console.warn("Unable to save progress", error);
    }

    return countryProgress;
}


function renderLevelSelector() {

    const progress = getCountryProgress();

    levelSelector.innerHTML = "";

    levelProgress.textContent =
        `${progress.completedLevels.length}/${MAX_LEVEL} completed`;

    for (let level = 1; level <= MAX_LEVEL; level++) {

        const button = document.createElement("button");

        const completed =
            progress.completedLevels.includes(level);

        const unlocked =
            level <= progress.unlockedLevel;

        const selected =
            level === currentLevel;

        button.className = "level-button";

        button.classList.toggle("completed", completed);
        button.classList.toggle("selected", selected);

        button.disabled = !unlocked;

        let status;

        if (completed) {
            status = `${progress.bestScores[level]}/1000`;
        } else if (unlocked) {
            status = "Ready";
        } else {
            status = "🔒 Locked";
        }

        button.innerHTML = `
            Level ${level}
            <span>${status}</span>
        `;

        button.addEventListener("click", () => {

            if (loading || currentMode !== "play") {
                return;
            }

            if (currentLevel === level) {
                return;
            }

            currentLevel = level;

            renderLevelSelector();

            startGame();
        });

        levelSelector.appendChild(button);
    }

    levelDescription.textContent =
        `Level ${currentLevel} — ` +
        `${levelConfig[currentLevel].name} | ` +
        `Passing score: ${PASSING_SCORE}/1000`;
}

function fitMapToScreen() {

    const map = document.getElementById("map");

    if (!map || map.hasAttribute("hidden")) {
        return;
    }

    const mapTop =
        map.getBoundingClientRect().top + window.scrollY;

    const availableHeight =
        window.innerHeight - mapTop - 20;

    map.style.setProperty(
        "--available-map-height",
        `${Math.max(240, availableHeight)}px`
    );
}

// Load selected country
async function loadGame() {
    
    nextLevelButton.hidden = true;
    loading = true;
    countrySelector.value = currentCountry;
    currentLevel =
    getCountryProgress(currentCountry).unlockedLevel;

    renderLevelSelector();

    levelPanel.hidden = currentMode === "learn";
    reviewControls.hidden = true;
    countrySelector.disabled = true;

    gameFinished = true;

    nextButton.hidden = true;
    restartButton.hidden = true;

    questionElement.textContent = "Loading game...";
    instructions.textContent = "";
    resultElement.textContent = "";

    svg.selectAll("*").remove();

    const config = countryConfig[currentCountry];

    try {

        const [mapData, cities, landmarks] =
            await Promise.all([
                d3.json(config.map),
                d3.json(config.cities),
                d3.json(config.landmarks)
            ]);

        allCities = cities;
        allLandmarks = landmarks;

        if (currentCountry === "usa") {

            allStates = topojson
                .feature(
                    mapData,
                    mapData.objects.states
                )
                .features
                .filter(state => {
                    return Number(state.id) <= 56 &&
                        ![2, 11, 15].includes(
                            Number(state.id)
                        );
                })
                .map(state => ({
                    ...state,
                    eligible: true
                }));

        } else {

            allStates = mapData.features
                .map(normalizeIndiaFeature)
                .map(normalizeGeometry);
        }

        // Select the correct map projection
        projection = config.projection();

        projection.fitExtent(
            [[25, 25], [width - 25, height - 25]],
            {
                type: "FeatureCollection",
                features: allStates
            }
        );

        path.projection(projection);

        // Draw country boundaries
        svg.selectAll("path")
            .data(allStates)
            .join("path")
            .attr("class", "state")
            .attr("d", path);

        document.getElementById("edition-title")
            .textContent =
                `Find the Place - ${config.name} Edition`;

        console.log("Country:", config.name);

        console.log(
            "Eligible states:",
            allStates.filter(s => s.eligible).length
        );

        console.log("Cities:", allCities.length);
        console.log("Landmarks:", allLandmarks.length);

        summaryElement.hidden = true;
        reviewControls.hidden = true;

        svg.node().removeAttribute("hidden");

        if (currentMode === "learn") {

            gameStats.hidden = true;
            learnControls.hidden = false;

            showStudyMap();

        } else {

            gameStats.hidden = false;
            learnControls.hidden = true;

            startGame();
        }

    } catch (error) {

        console.error(error);

        questionElement.textContent =
            "Unable to load game.";

        instructions.textContent =
            "Please refresh or select another country.";

    } finally {

        loading = false;
        countrySelector.disabled = false;
    }
}


// Register event handlers once

backToSummaryButton.addEventListener(
    "click",
    returnToSummary
);

svg.on("click", handleGuess);

nextButton.addEventListener("click", nextQuestion);

restartButton.addEventListener("click", startGame);


playModeButton.addEventListener("click", () => {
    switchMode("play");
});

learnModeButton.addEventListener("click", () => {
    switchMode("learn");
});

learnControls.querySelectorAll("button")
    .forEach(button => {

        button.addEventListener("click", () => {

            if (loading || currentMode !== "learn") {
                return;
            }

            studyCategory = button.dataset.category;

            showStudyMap();
        });
    });

nextLevelButton.addEventListener("click", () => {

    if (loading || !gameFinished ||
        currentMode !== "play") {
        return;
    }

    const progress = getCountryProgress();

    if (
        currentLevel < MAX_LEVEL &&
        totalScore >= PASSING_SCORE &&
        currentLevel + 1 <= progress.unlockedLevel
    ) {
        currentLevel++;

        renderLevelSelector();

        startGame();
    }
});

countrySelector.addEventListener("change", () => {

    currentCountry = countrySelector.value;

    loadGame();
});
window.addEventListener("resize", fitMapToScreen);

window.addEventListener("load", fitMapToScreen);

// Initial game
currentCountry = countrySelector.value;

loadGame();

