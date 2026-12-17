
// =====================================
// 1. AI 모델 주소
// =====================================

const MODEL_URL =
    "https://teachablemachine.withgoogle.com/models/OSv9A-8kz/";


// =====================================
// 2. HTML 요소 가져오기
// =====================================

// 카메라 요소
const cameraBox = document.getElementById("cameraBox");
const startButton = document.getElementById("startButton");
const stopButton = document.getElementById("stopButton");
const status = document.getElementById("status");

// 사진 요소
const imageInput = document.getElementById("imageInput");
const imagePreviewBox = document.getElementById("imagePreviewBox");
const analyzeImageButton =
    document.getElementById("analyzeImageButton");
const imageStatus = document.getElementById("imageStatus");

// AI 결과 요소
const poseResult = document.getElementById("poseResult");
const accuracy = document.getElementById("accuracy");
const progressBar = document.getElementById("progressBar");
const resultSource = document.getElementById("resultSource");

// 자세 교정 요소
const guideTitle = document.getElementById("guideTitle");
const guideText = document.getElementById("guideText");
const correctionList =
    document.getElementById("correctionList");


// =====================================
// 3. 변수
// =====================================

// AI 모델
let model = null;
let modelPromise = null;

// 분석 요청 순서 관리
let predictionQueue = Promise.resolve();

// 카메라 전용 변수
let cameraStream = null;
let cameraVideo = null;

let isRunning = false;

let cameraSession = 0;

let animationFrameId = null;

// 사진 전용 변수
let selectedImage = null;
let imageObjectUrl = null;

let imageVersion = 0;

let isImageAnalyzing = false;


// =====================================
// 4. AI 모델 불러오기
// =====================================

async function loadModel() {

    // 이미 모델이 있으면 재사용
    if (model) {
        return model;
    }

    // 모델을 불러오는 중이면 기다리기
    if (modelPromise) {
        return modelPromise;
    }

    modelPromise = tmImage.load(
        MODEL_URL + "model.json",
        MODEL_URL + "metadata.json"
    );

    try {

        model = await modelPromise;

        console.log("AI 모델 불러오기 성공");

        return model;

    } catch (error) {

        model = null;

        console.error("AI 모델 오류:", error);

        throw new Error(
            "AI 모델을 불러오지 못했습니다. 모델 주소와 인터넷 연결을 확인하세요."
        );

    } finally {

        modelPromise = null;

    }

}


// =====================================
// 5. AI 예측 요청 순서 관리
// =====================================

function predictWithModel(input) {

    // 이전 예측이 끝난 다음 실행
    const task = predictionQueue.then(async function() {

        if (!model) {
            throw new Error("AI 모델이 준비되지 않았습니다.");
        }

        return await model.predict(input);

    });

    // 오류가 발생해도 다음 분석이 진행되도록 처리
    predictionQueue = task.catch(function(error) {

        console.error("예측 작업 오류:", error);

    });

    return task;

}


// =====================================
// 6. 자세별 교정 안내
// =====================================

const exerciseGuides = {

    // 정면 올바른 자세
    "정면_올바른자세": {

        title: "올바른 자세입니다!",

        message: "좋습니다! 현재 자세를 유지하면서 운동하세요.",

        corrections: [
            "양쪽 팔의 높이와 움직임을 균형 있게 유지하세요.",
            "어깨가 한쪽으로 기울지 않도록 주의하세요.",
            "허리와 상체를 안정적으로 유지하세요.",
            "바를 당길 때 좌우 균형을 맞추세요."
        ]

    },


    // 정면 잘못된 자세
    "정면_잘못된자세": {

        title: "정면 자세 교정이 필요합니다.",

        message: "좌우 균형과 어깨 위치를 확인하세요.",

        corrections: [
            "잘못된 부분: 양쪽 어깨의 높이가 서로 다를 수 있습니다.",
            "교정 방법: 양쪽 어깨를 수평으로 유지하세요.",
            "잘못된 부분: 양쪽 팔의 움직임이 불균형할 수 있습니다.",
            "교정 방법: 양쪽 팔에 동일한 힘을 주어 바를 당기세요.",
            "주의 사항: 몸이 한쪽으로 기울지 않도록 하세요."
        ]

    },


    // 측면 올바른 자세
    "측면_올바른자세": {

        title: "올바른 자세입니다!",

        message: "상체를 안정적으로 유지하고 있습니다.",

        corrections: [
            "가슴을 자연스럽게 펴고 운동하세요.",
            "허리를 과도하게 꺾지 마세요.",
            "상체를 안정적으로 유지하세요.",
            "바를 천천히 당기고 천천히 놓으세요."
        ]

    },


    // 측면 잘못된 자세
    "측면_잘못된자세": {

        title: "측면 자세 교정이 필요합니다.",

        message: "상체와 허리의 위치를 확인하세요.",

        corrections: [
            "잘못된 부분: 상체를 지나치게 뒤로 젖힐 수 있습니다.",
            "교정 방법: 상체를 약간만 뒤로 기울이고 자세를 고정하세요.",
            "잘못된 부분: 허리를 과도하게 꺾을 수 있습니다.",
            "교정 방법: 복부에 힘을 주고 허리를 자연스럽게 유지하세요.",
            "잘못된 부분: 몸의 반동을 사용할 수 있습니다.",
            "교정 방법: 반동 없이 등 근육의 힘으로 바를 당기세요."
        ]

    },


    // 분석 불가
    "분석불가": {

        title: "자세를 분석할 수 없습니다.",

        message: "카메라 또는 사진을 다시 확인해 주세요.",

        corrections: [
            "몸 전체가 화면에 잘 보이도록 촬영하세요.",
            "운동 기구와 팔의 움직임이 보이도록 하세요.",
            "주변 조명을 밝게 해주세요.",
            "카메라와 적절한 거리를 유지하세요."
        ]

    }

};


// =====================================
// 7. 자세별 안내 찾기
// =====================================

function getExerciseGuide(pose) {

    // 정확히 일치하는 클래스명 확인
    if (exerciseGuides[pose]) {

        return exerciseGuides[pose];

    }

    // 공백, 밑줄, 하이픈 제거
    const name = pose.replace(/[\s_-]/g, "");

    // 분석 불가
    if (name.includes("분석불가")) {

        return exerciseGuides["분석불가"];

    }

    // 잘못된 자세인지 확인
    const isWrong =
        name.includes("잘못") ||
        name.includes("틀린") ||
        name.includes("불량") ||
        name.includes("incorrect") ||
        name.includes("bad");

    // 올바른 자세인지 확인
    const isCorrect =
        name.includes("올바른") ||
        name.includes("정상") ||
        name.includes("correct") ||
        name.includes("good");

    // 정면 자세
    if (name.includes("정면")) {

        if (isWrong) {
            return exerciseGuides["정면_잘못된자세"];
        }

        if (isCorrect) {
            return exerciseGuides["정면_올바른자세"];
        }

    }

    // 측면 자세
    if (name.includes("측면")) {

        if (isWrong) {
            return exerciseGuides["측면_잘못된자세"];
        }

        if (isCorrect) {
            return exerciseGuides["측면_올바른자세"];
        }

    }

    // 방향이 구분되지 않는 잘못된 자세
    if (isWrong) {

        return {

            title: "잘못된 자세입니다.",

            message: "운동 자세를 다시 확인하고 교정해 주세요.",

            corrections: [
                "상체를 과도하게 뒤로 젖히지 마세요.",
                "허리를 과도하게 꺾지 마세요.",
                "양쪽 어깨의 균형을 유지하세요.",
                "몸의 반동을 사용하지 마세요.",
                "등 근육을 사용하여 천천히 바를 당기세요."
            ]

        };

    }

    // 방향이 구분되지 않는 올바른 자세
    if (isCorrect) {

        return {

            title: "올바른 자세입니다!",

            message: "현재 자세를 유지하세요.",

            corrections: [
                "가슴을 자연스럽게 펴세요.",
                "허리와 상체를 안정적으로 유지하세요.",
                "양쪽 팔의 균형을 맞추세요.",
                "반동 없이 천천히 운동하세요."
            ]

        };

    }

    // 등록되지 않은 클래스
    return {

        title: "자세 교정 안내",

        message: "해당 자세에 대한 세부 안내를 확인할 수 없습니다.",

        corrections: [
            "인식된 클래스명: " + pose,
            "Teachable Machine의 클래스명을 확인하세요.",
            "클래스명과 교정 안내 이름이 일치하는지 확인하세요."
        ]

    };

}


// =====================================
// 8. 교정 안내 화면 표시
// =====================================

function showGuide(pose) {

    const guide = getExerciseGuide(pose);

    // 안내 제목
    guideTitle.textContent = guide.title;

    // 안내 설명
    guideText.textContent = guide.message;

    // 기존 목록 삭제
    correctionList.innerHTML = "";

    // 교정 방법 표시
    for (
        let i = 0;
        i < guide.corrections.length;
        i++
    ) {

        const li = document.createElement("li");

        li.textContent = guide.corrections[i];

        correctionList.appendChild(li);

    }

}


// =====================================
// 9. 분석 결과 표시
// =====================================

function showResult(predictions, source) {

    if (!predictions || predictions.length === 0) {
        return;
    }

    let bestPrediction = predictions[0];

    // 가장 높은 확률 찾기
    for (let i = 1; i < predictions.length; i++) {

        if (
            predictions[i].probability >
            bestPrediction.probability
        ) {

            bestPrediction = predictions[i];

        }

    }

    const pose = bestPrediction.className;

    const confidence = bestPrediction.probability;

    const percent = confidence * 100;

    // 신뢰도 표시
    accuracy.textContent =
        percent.toFixed(1) + "%";

    progressBar.style.width =
        percent + "%";

    // 분석 방식 표시
    resultSource.textContent =
        "분석 방식: " + source;


    // 분석 불가
    if (
        pose.replace(/[\s_-]/g, "") === "분석불가"
    ) {

        poseResult.textContent = "분석 불가";

        showGuide("분석불가");

        return;

    }


    // 신뢰도 부족
    if (confidence < 0.65) {

        poseResult.textContent =
            "판별 불확실";

        guideTitle.textContent =
            "자세 판별이 불확실합니다.";

        guideText.textContent =
            "AI가 자세를 정확하게 인식하지 못했습니다.";

        correctionList.innerHTML = "";

        const messages = [
            "몸 전체가 화면에 보이도록 촬영하세요.",
            "운동 기구와 팔이 잘 보이도록 하세요.",
            "주변 조명을 밝게 해주세요.",
            "카메라와 적절한 거리를 유지하세요."
        ];

        for (let i = 0; i < messages.length; i++) {

            const li = document.createElement("li");

            li.textContent = messages[i];

            correctionList.appendChild(li);

        }

        return;

    }


    // 정상 분석 결과
    poseResult.textContent = pose;

    // 자세 교정 안내 표시
    showGuide(pose);

}


// =====================================
// 10. 분석 결과 초기화
// =====================================

function resetResult() {

    poseResult.textContent =
        "분석 대기 중";

    accuracy.textContent =
        "0%";

    progressBar.style.width =
        "0%";

    resultSource.textContent =
        "아직 분석된 결과가 없습니다.";

    guideTitle.textContent =
        "자세 분석 대기 중";

    guideText.textContent =
        "AI 분석을 시작하면 자세 교정 방법이 표시됩니다.";

    correctionList.innerHTML =
        "<li>아직 분석 결과가 없습니다.</li>";

}


// =====================================
// 11. 카메라 완전히 종료
// =====================================

function stopCamera() {

    // 기존 카메라 작업 무효화
    cameraSession++;

    isRunning = false;

    // 예약된 분석 취소
    if (animationFrameId !== null) {

        cancelAnimationFrame(animationFrameId);

        animationFrameId = null;

    }

    // 영상 정지
    if (cameraVideo) {

        cameraVideo.pause();

        cameraVideo.srcObject = null;

        cameraVideo = null;

    }

    // 실제 카메라 장치 정지
    if (cameraStream) {

        cameraStream.getTracks().forEach(function(track) {

            track.stop();

        });

        cameraStream = null;

    }

    // 버튼 상태 복구
    startButton.disabled = false;

    stopButton.disabled = true;

}


// =====================================
// 12. 카메라 분석 시작
// =====================================

startButton.addEventListener("click", async function() {

    if (isRunning) {
        return;
    }

    // 새로운 카메라 세션
    const currentSession = ++cameraSession;

    isRunning = true;

    // 시작 버튼 비활성화
    startButton.disabled = true;

    // 준비 중에도 종료 버튼 활성화
    stopButton.disabled = false;

    resetResult();

    cameraBox.innerHTML =
        "<p>카메라를 준비하고 있습니다.</p>";

    status.textContent =
        "카메라 권한을 확인하고 있습니다.";

    try {

        // 브라우저 카메라 지원 확인
        if (
            !navigator.mediaDevices ||
            !navigator.mediaDevices.getUserMedia
        ) {

            throw new Error(
                "카메라를 사용할 수 없습니다. HTTPS 또는 localhost 환경에서 실행해 주세요."
            );

        }


        // 카메라 권한 요청
        const stream =
            await navigator.mediaDevices.getUserMedia({

                video: {

                    facingMode: "user",

                    width: {
                        ideal: 640
                    },

                    height: {
                        ideal: 480
                    }

                },

                audio: false

            });


        // 카메라 요청 중 종료했는지 확인
        if (
            !isRunning ||
            currentSession !== cameraSession
        ) {

            stream.getTracks().forEach(function(track) {

                track.stop();

            });

            return;

        }


        cameraStream = stream;


        // 영상 요소 생성
        cameraVideo = document.createElement("video");

        cameraVideo.autoplay = true;

        cameraVideo.playsInline = true;

        cameraVideo.muted = true;

        cameraVideo.srcObject = cameraStream;


        // 카메라 영역에만 표시
        cameraBox.innerHTML = "";

        cameraBox.appendChild(cameraVideo);


        // 영상 재생
        await cameraVideo.play();


        // 영상 실행 중 종료했는지 확인
        if (
            !isRunning ||
            currentSession !== cameraSession
        ) {
            return;
        }


        status.textContent =
            "카메라 실행 완료. AI 모델을 불러옵니다.";


        // AI 모델 불러오기
        await loadModel();


        // 모델 로딩 중 종료했는지 확인
        if (
            !isRunning ||
            currentSession !== cameraSession
        ) {
            return;
        }


        status.textContent =
            "실시간 카메라 자세 분석 중입니다.";


        // 실시간 분석 시작
        predictCamera(currentSession);


    } catch (error) {

        console.error("카메라 실행 오류:", error);

        // 이미 종료된 세션이면 아무것도 하지 않음
        if (currentSession !== cameraSession) {
            return;
        }

        stopCamera();

        cameraBox.innerHTML =
            "<p>카메라를 실행할 수 없습니다.</p>";

        status.textContent =
            "카메라 오류: " + error.message;

    }

});


// =====================================
// 13. 카메라 실시간 분석
// =====================================

async function predictCamera(currentSession) {

    // 카메라 상태 확인
    if (
        !isRunning ||
        currentSession !== cameraSession ||
        !cameraVideo ||
        !model
    ) {
        return;
    }

    try {

        // 영상 준비 상태 확인
        if (
            cameraVideo.readyState <
            HTMLMediaElement.HAVE_CURRENT_DATA
        ) {

            animationFrameId =
                requestAnimationFrame(function() {

                    predictCamera(currentSession);

                });

            return;

        }


        // 카메라 영상 분석
        const predictions =
            await predictWithModel(cameraVideo);


        // 분석 도중 종료했는지 확인
        if (
            !isRunning ||
            currentSession !== cameraSession
        ) {
            return;
        }


        // 결과 표시
        showResult(
            predictions,
            "실시간 카메라"
        );


    } catch (error) {

        console.error("카메라 분석 오류:", error);

        if (currentSession !== cameraSession) {
            return;
        }

        stopCamera();

        cameraBox.innerHTML =
            "<p>카메라 분석 중 오류가 발생했습니다.</p>";

        status.textContent =
            "카메라 분석 오류: " + error.message;

        return;

    }


    // 다음 분석 예약
    if (
        isRunning &&
        currentSession === cameraSession
    ) {

        animationFrameId =
            requestAnimationFrame(function() {

                predictCamera(currentSession);

            });

    }

}


// =====================================
// 14. 카메라 분석 종료 버튼
// =====================================

stopButton.addEventListener("click", function() {

    stopCamera();

    cameraBox.innerHTML =
        "<p>카메라가 종료되었습니다.</p>";

    status.textContent =
        "카메라 분석이 종료되었습니다.";

});


// =====================================
// 15. 사진 업로드
// =====================================

imageInput.addEventListener("change", function(event) {

    const file = event.target.files[0];

    if (!file) {
        return;
    }

    // 이전 사진 선택 무효화
    imageVersion++;

    // 이미지 파일 확인
    if (!file.type.startsWith("image/")) {

        selectedImage = null;

        analyzeImageButton.disabled = true;

        imagePreviewBox.innerHTML =
            "<p>이미지 파일만 업로드할 수 있습니다.</p>";

        imageStatus.textContent =
            "이미지 파일만 업로드할 수 있습니다.";

        return;

    }


    // 이전 사진 주소 제거
    if (imageObjectUrl) {

        URL.revokeObjectURL(imageObjectUrl);

        imageObjectUrl = null;

    }


    selectedImage = null;

    analyzeImageButton.disabled = true;

    imagePreviewBox.innerHTML =
        "<p>사진을 불러오는 중입니다.</p>";

    imageStatus.textContent =
        "사진을 불러오는 중입니다.";


    // 사진 주소 생성
    imageObjectUrl =
        URL.createObjectURL(file);


    const image = new Image();


    // 사진 불러오기 성공
    image.onload = function() {

        selectedImage = image;

        // 사진 영역만 변경
        imagePreviewBox.innerHTML = "";

        imagePreviewBox.appendChild(image);

        analyzeImageButton.disabled =
            isImageAnalyzing;

        imageStatus.textContent =
            "사진 업로드 완료! 사진 분석하기를 눌러주세요.";

    };


    // 사진 불러오기 실패
    image.onerror = function() {

        selectedImage = null;

        analyzeImageButton.disabled = true;

        imageStatus.textContent =
            "사진을 불러오지 못했습니다.";

    };


    image.src = imageObjectUrl;

});


// =====================================
// 16. 사진 분석
// =====================================

analyzeImageButton.addEventListener("click", async function() {

    if (
        !selectedImage ||
        isImageAnalyzing
    ) {
        return;
    }

    // 현재 선택한 사진을 별도로 보관
    const imageForAnalysis = selectedImage;

    const currentImageVersion = imageVersion;


    try {

        isImageAnalyzing = true;

        analyzeImageButton.disabled = true;

        imageStatus.textContent =
            "AI 모델을 준비하고 있습니다.";


        // AI 모델 불러오기
        await loadModel();


        // 사진이 변경되었는지 확인
        if (
            currentImageVersion !== imageVersion ||
            imageForAnalysis !== selectedImage
        ) {
            return;
        }


        if (!imageForAnalysis.complete) {

            throw new Error(
                "사진을 다시 선택해 주세요."
            );

        }


        imageStatus.textContent =
            "사진을 분석하고 있습니다.";


        // 업로드한 사진만 분석
        const predictions =
            await predictWithModel(imageForAnalysis);


        // 분석 중 다른 사진을 선택했는지 확인
        if (
            currentImageVersion !== imageVersion ||
            imageForAnalysis !== selectedImage
        ) {
            return;
        }


        // 분석 결과 표시
        showResult(
            predictions,
            "업로드 사진"
        );


        imageStatus.textContent =
            "사진 분석이 완료되었습니다.";


    } catch (error) {

        console.error("사진 분석 오류:", error);

        imageStatus.textContent =
            "사진 분석 오류: " + error.message;

    } finally {

        isImageAnalyzing = false;

        analyzeImageButton.disabled =
            !selectedImage;

    }

});


// =====================================
// 17. 초기 화면 설정
// =====================================

stopButton.disabled = true;

startButton.disabled = false;

analyzeImageButton.disabled = true;

status.textContent =
    "카메라 분석 대기 중입니다.";

imageStatus.textContent =
    "사진 분석 대기 중입니다.";

resetResult();
