import './style.css';

const video = document.getElementById('camera');

async function start(){
  try{
    const stream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = stream;
    await video.play();
  } catch (error) {
    console.error('Error accessing camera:', error);  
  }

}

start();