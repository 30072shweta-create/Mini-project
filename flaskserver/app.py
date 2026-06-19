from flask import Flask, request, jsonify, send_from_directory
import torch
import cv2
import numpy as np
from transformers import AutoImageProcessor, AutoModelForDepthEstimation
from PIL import Image
import os

app = Flask(__name__)

# Load the depth estimation model
model_name = "LiheYoung/depth-anything-small-hf"
processor = AutoImageProcessor.from_pretrained(model_name)
model = AutoModelForDepthEstimation.from_pretrained(model_name)

# Output directory for depth maps
OUTPUT_DIR = "outputs"
os.makedirs(OUTPUT_DIR, exist_ok=True)

# Scaling factors (approximate, adjust based on real-world calibration)
PIXEL_TO_CM = 0.5  # Assume 1 pixel ≈ 0.5 cm (this is arbitrary; calibrate for accuracy)
DEPTH_SCALE = 100  # Scale relative depth to cm (e.g., 0.1 depth unit = 10 cm)

@app.route('/analyze', methods=['POST'])
def analyze():
    """
    Analyze pothole image for depth, width, height, and severity.
    Expects JSON: { "image_path": "uploads/example.jpg" }
    """
    data = request.get_json()
    if not data or 'image_path' not in data:
        return jsonify({"status": "error", "message": "image_path required"}), 400

    image_path = data['image_path']
    # Assuming images are in ../bot/uploads relative to app.py
    full_image_path = os.path.join(os.path.dirname(__file__), '..', 'bot', image_path)

    if not os.path.exists(full_image_path):
        return jsonify({"status": "error", "message": "Image not found"}), 404

    try:
        # Load image
        image = Image.open(full_image_path).convert("RGB")

        # Process with depth model
        inputs = processor(images=image, return_tensors="pt")
        with torch.no_grad():
            outputs = model(**inputs)
            predicted_depth = outputs.predicted_depth

        # Interpolate to original size
        prediction = torch.nn.functional.interpolate(
            predicted_depth.unsqueeze(1),
            size=image.size[::-1],  # (height, width)
            mode="bicubic",
            align_corners=False,
        ).squeeze().cpu().numpy()

        # Normalize depth map to 0-255 for saving as image
        depth_map_normalized = (prediction - prediction.min()) / (prediction.max() - prediction.min()) * 255
        depth_map_image = Image.fromarray(depth_map_normalized.astype(np.uint8))

        # Save depth map
        base_name = os.path.splitext(os.path.basename(image_path))[0]
        depth_filename = f"{base_name}_depth.jpg"
        depth_path = os.path.join(OUTPUT_DIR, depth_filename)
        depth_map_image.save(depth_path)

        # Calculate metrics using OpenCV
        depth_array = cv2.cvtColor(np.array(depth_map_image), cv2.COLOR_GRAY2BGR)  # Convert to BGR for processing
        depth_gray = cv2.cvtColor(depth_array, cv2.COLOR_BGR2GRAY)

        # Threshold to find low-depth areas (potholes)
        _, thresh = cv2.threshold(depth_gray, 50, 255, cv2.THRESH_BINARY_INV)  # Adjust threshold as needed

        # Find contours
        contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

        if contours:
            # Get the largest contour (assuming it's the pothole)
            largest_contour = max(contours, key=cv2.contourArea)
            x, y, w, h = cv2.boundingRect(largest_contour)

            # Approximate dimensions in cm
            width_cm = w * PIXEL_TO_CM
            height_cm = h * PIXEL_TO_CM

            # Depth: average depth in the contour area, scaled
            mask = np.zeros_like(depth_gray)
            cv2.drawContours(mask, [largest_contour], -1, 255, -1)
            mean_depth = cv2.mean(depth_gray, mask=mask)[0]
            depth_cm = mean_depth / 255 * DEPTH_SCALE  # Scale to cm
        else:
            # Fallback if no contours found
            width_cm = 0
            height_cm = 0
            depth_cm = 0

        # Classify severity
        if depth_cm < 5:
            severity = "Low"
        elif 5 <= depth_cm < 10:
            severity = "Medium"
        else:
            severity = "High"

        # Response
        response = {
            "status": "success",
            "depth_image": depth_filename,
            "depth_cm": round(depth_cm, 2),
            "width_cm": round(width_cm, 2),
            "height_cm": round(height_cm, 2),
            "severity": severity
        }

        return jsonify(response)

    except Exception as e:
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/output/<filename>')
def output_file(filename):
    """
    Serve processed depth images.
    """
    return send_from_directory(OUTPUT_DIR, filename)

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
