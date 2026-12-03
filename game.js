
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


// Game state
let allCities = [];
let allStates = [];
let allLandmarks = [];
let questions = [];
let currentQuestion = 0;
let totalScore = 0;
let answered = false;
let gameFinished = false;

// HTML elements
const questionElement = document.getElementById("question");
const progressElement = document.getElementById("progress");
const scoreElement = document.getElementById("score");
const resultElement = document.getElementById("coordinates");
const instructions = document.getElementById("instructions");
const nextButton = document.getElementById("next-button");
const restartButton = document.getElementById("restart-button");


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

    if (distance <= 25) return 100;
    if (distance <= 50) return 80;
    if (distance <= 100) return 60;
    if (distance <= 200) return 40;
    if (distance <= 500) return 20;

    return 0;
}


// Start a new game

function startGame() {

    // Select 3 random states
    const stateQuestions = d3.shuffle(
        allStates.filter(state => state.eligible)
    )
        .slice(0, 3)
        .map(state => ({
            type: "state",
            name: state.properties.name,
            id: state.id
        }));

    // Select 4 familiar cities
    const cityQuestions = d3.shuffle(allCities.slice(0, 30))
        .slice(0, 4)
        .map(city => ({
            ...city,
            type: "city"
        }));

    // Select 3 random landmarks
    const landmarkQuestions = d3.shuffle([...allLandmarks])
        .slice(0, 3)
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
    answered = false;
    gameFinished = false;

    restartButton.hidden = true;

    showQuestion();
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

    resultElement.textContent =
        `You were ${Math.round(distance)} miles away! ` +
        `Points earned: ${points}/100`;

    instructions.textContent =
        "Red: Your guess | Green: Actual location";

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
}


// Route the guess based on question type
function handleGuess(event) {

    if (loading || answered || gameFinished) {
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


// Final results
function finishGame() {

    gameFinished = true;

    clearMap();

    questionElement.textContent = "Game Complete!";

    progressElement.textContent = "10 of 10 completed";

    instructions.textContent =
        `You have completed the ${countryConfig[currentCountry].name} geography challenge.`;

    resultElement.textContent =
        `Final Score: ${totalScore} / 1000`;

    nextButton.hidden = true;
    restartButton.hidden = false;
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


// Load selected country
async function loadGame() {

    loading = true;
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

        startGame();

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
svg.on("click", handleGuess);

nextButton.addEventListener("click", nextQuestion);

restartButton.addEventListener("click", startGame);

countrySelector.addEventListener("change", () => {

    currentCountry = countrySelector.value;

    loadGame();
});


// Initial game
loadGame();

