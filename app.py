import os
import re
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from flask import Flask, jsonify, render_template

app = Flask(__name__)

# XML namespace for Atom feeds
NS = {'atom': 'http://www.w3.org/2005/Atom'}

class HTMLTextExtractor(HTMLParser):
    def __init__(self):
        super().__init__()
        self.text = []

    def handle_data(self, data):
        self.text.append(data)

    def get_text(self):
        return "".join(self.text)

def clean_html_to_text(html_content):
    """Strips HTML tags and normalizes spaces for plain text preview/tweeting."""
    try:
        parser = HTMLTextExtractor()
        parser.feed(html_content)
        text = parser.get_text()
        return " ".join(text.split())
    except Exception:
        # Fallback if parser fails
        return re.sub(r'<[^>]*>', '', html_content).strip()

@app.route("/")
def index():
    return render_template("index.html")

@app.route("/api/release-notes")
def get_release_notes():
    url = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
    try:
        # Fetch the XML feed
        req = urllib.request.Request(
            url, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req) as response:
            xml_data = response.read()

        # Parse XML
        root = ET.fromstring(xml_data)
        
        feed_title = root.find('atom:title', NS).text if root.find('atom:title', NS) is not None else "BigQuery Release Notes"
        feed_updated = root.find('atom:updated', NS).text if root.find('atom:updated', NS) is not None else ""
        
        entries = []
        for entry_elem in root.findall('atom:entry', NS):
            date_title = entry_elem.find('atom:title', NS).text
            entry_id = entry_elem.find('atom:id', NS).text
            
            link_elem = entry_elem.find('atom:link', NS)
            alternate_link = link_elem.attrib.get('href') if link_elem is not None else "https://cloud.google.com/bigquery/docs/release-notes"
            
            content_elem = entry_elem.find('atom:content', NS)
            content_html = content_elem.text if content_elem is not None else ""
            
            # Split the HTML content by h3 tags to isolate individual updates
            raw_updates = re.split(r'(?=<h3>)', content_html)
            updates = []
            
            for part in raw_updates:
                part = part.strip()
                if not part:
                    continue
                
                # Check for <h3>Type</h3> structure
                match = re.match(r'<h3>(.*?)</h3>(.*)', part, re.DOTALL)
                if match:
                    update_type = match.group(1).strip()
                    update_body_html = match.group(2).strip()
                else:
                    update_type = "Update"
                    update_body_html = part
                
                text_preview = clean_html_to_text(update_body_html)
                
                updates.append({
                    "type": update_type,
                    "content_html": update_body_html,
                    "text_preview": text_preview
                })
            
            entries.append({
                "id": entry_id,
                "date": date_title,
                "link": alternate_link,
                "updates": updates
            })
            
        return jsonify({
            "status": "success",
            "title": feed_title,
            "updated": feed_updated,
            "entries": entries
        })
        
    except Exception as e:
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == "__main__":
    app.run(debug=True, host="127.0.0.1", port=5000)
