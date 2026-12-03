
const svg = d3.select("#map");

const width = 960;
const height = 600;

const projection = d3.geoAlbers();
const path = d3.geoPath(projection);

const TOTAL_QUESTIONS = 10;

// Game state
let allCities = [];
let selectedCities = [];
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


// Calculate geographical distance in miles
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


// Calculate points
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

    selectedCities = d3.shuffle([...allCities])
        .slice(0, TOTAL_QUESTIONS);

    currentQuestion = 0;
    totalScore = 0;
    answered = false;
    gameFinished = false;

    restartButton.hidden = true;

    showQuestion();
}


// Display current question
function showQuestion() {

    answered = false;

    svg.selectAll(".game-result").remove();

    const city = selectedCities[currentQuestion];

    const duplicateName = allCities.filter(
    c => c.name === city.name
).length > 1;

questionElement.textContent = duplicateName
    ? `Where is ${city.name}, ${city.state}?`
    : `Where is ${city.name}?`;

    progressElement.textContent =
        `Question ${currentQuestion + 1} of ${TOTAL_QUESTIONS}`;

    scoreElement.textContent =
        `Score: ${totalScore}`;

    instructions.textContent =
        "Click on the map to locate the city.";

    resultElement.textContent = "";

    nextButton.hidden = true;

    svg.style("cursor", "crosshair");
}


// Draw a marker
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


// Handle player's guess
function handleGuess(event) {

    if (answered || gameFinished) {
        return;
    }

    answered = true;

    const city = selectedCities[currentQuestion];

    const [x, y] = d3.pointer(event, svg.node());

    const [longitude, latitude] =
        projection.invert([x, y]);

    const [actualX, actualY] = projection([
        city.longitude,
        city.latitude
    ]);

    const distance = calculateDistance(
        latitude,
        longitude,
        city.latitude,
        city.longitude
    );

    const points = calculateScore(distance);

    totalScore += points;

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

    // Player and actual city markers
    drawMarker(x, y, "red");
    drawMarker(actualX, actualY, "green");

    // City label
    svg.append("text")
        .attr("class", "game-result")
        .attr("x", actualX + 12)
        .attr("y", actualY - 10)
        .attr("font-size", "15px")
        .attr("font-weight", "bold")
        .attr("fill", "green")
        .attr("pointer-events", "none")
        .text(`${city.name}, ${city.state}`);

    resultElement.textContent =
        `You were ${Math.round(distance)} miles away! ` +
        `Points earned: ${points}/100`;

    scoreElement.textContent =
        `Score: ${totalScore}`;

    instructions.textContent =
        "Red: Your guess | Green: Actual location";

    nextButton.textContent =
        currentQuestion === TOTAL_QUESTIONS - 1
            ? "See Results"
            : "Next City";

    nextButton.hidden = false;

    svg.style("cursor", "default");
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


// Display final results
function finishGame() {

    gameFinished = true;

    svg.selectAll(".game-result").remove();

    questionElement.textContent = "Game Complete!";

    progressElement.textContent = "10 of 10 completed";

    instructions.textContent =
        "You have completed all 10 cities.";

    resultElement.textContent =
        `Final Score: ${totalScore} / 1000`;

    nextButton.hidden = true;
    restartButton.hidden = false;
}


// Load map and city data
async function loadGame() {

    const [us, cities] = await Promise.all([
        d3.json("data/us-states.json"),
        d3.json("data/cities.json")
    ]);

    allCities = cities;

    const states = topojson
        .feature(us, us.objects.states)
        .features
        .filter(state => {
            return Number(state.id) <= 56 &&
                   ![2, 15].includes(Number(state.id));
        });

    projection.fitExtent(
        [[25, 25], [width - 25, height - 25]],
        {
            type: "FeatureCollection",
            features: states
        }
    );

    svg.selectAll("path")
        .data(states)
        .join("path")
        .attr("class", "state")
        .attr("d", path);

    svg.on("click", handleGuess);

    nextButton.addEventListener("click", nextQuestion);

    restartButton.addEventListener("click", startGame);

    startGame();
}


loadGame().catch(error => {
    console.error(error);
    questionElement.textContent = "Unable to load game.";
});
