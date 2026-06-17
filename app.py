import os
import re
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, jsonify, render_template

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def parse_release_notes():
    try:
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        response = requests.get(FEED_URL, headers=headers, timeout=15)
        response.raise_for_status()
    except Exception as e:
        print(f"Error fetching feed: {e}")
        return []

    try:
        # The XML feed uses the atom namespace
        root = ET.fromstring(response.content)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        entries = root.findall('atom:entry', ns)
        
        parsed_entries = []
        item_id_counter = 0

        for entry in entries:
            # Get date (title is typically the date in Google release feeds, e.g. "June 15, 2026")
            date_str = entry.find('atom:title', ns).text or ''
            entry_id = entry.find('atom:id', ns).text or ''
            link_el = entry.find("atom:link[@rel='alternate']", ns)
            link_href = link_el.attrib.get('href', '') if link_el is not None else ''
            
            # Content is html
            content_el = entry.find('atom:content', ns)
            if content_el is None or not content_el.text:
                continue
                
            content_html = content_el.text
            soup = BeautifulSoup(content_html, 'html.parser')
            
            # Group children of soup by headers
            # Typically, we have <h3>Category</h3> followed by paragraphs/lists.
            current_category = "General"
            current_html_parts = []
            
            for child in soup.contents:
                if child.name in ['h1', 'h2', 'h3', 'h4', 'h5', 'h6']:
                    # If we already accumulated some content for a previous category, save it
                    if current_html_parts:
                        description_html = "".join(str(c) for c in current_html_parts).strip()
                        # Extract plain text
                        plain_text = BeautifulSoup(description_html, 'html.parser').get_text(separator=' ').strip()
                        plain_text = re.sub(r'\s+', ' ', plain_text)
                        
                        parsed_entries.append({
                            'id': f"item-{item_id_counter}",
                            'date': date_str,
                            'category': current_category,
                            'description': description_html,
                            'plain_text': plain_text,
                            'link': link_href
                        })
                        item_id_counter += 1
                        current_html_parts = []
                    
                    current_category = child.get_text().strip()
                else:
                    if str(child).strip():
                        current_html_parts.append(child)
            
            # Save the last accumulated block
            if current_html_parts:
                description_html = "".join(str(c) for c in current_html_parts).strip()
                plain_text = BeautifulSoup(description_html, 'html.parser').get_text(separator=' ').strip()
                plain_text = re.sub(r'\s+', ' ', plain_text)
                
                parsed_entries.append({
                    'id': f"item-{item_id_counter}",
                    'date': date_str,
                    'category': current_category,
                    'description': description_html,
                    'plain_text': plain_text,
                    'link': link_href
                })
                item_id_counter += 1
                
        return parsed_entries
    except Exception as e:
        print(f"Error parsing feed: {e}")
        import traceback
        traceback.print_exc()
        return []

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/releases')
def get_releases():
    releases = parse_release_notes()
    return jsonify(releases)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
