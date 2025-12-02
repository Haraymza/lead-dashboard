import React, { useState, useEffect, useMemo } from 'react';

import { Search, Loader2, BarChart3, Clock, Calendar } from 'lucide-react';



// --- CONFIGURATION REQUIRED ---

// 1. Get your Spreadsheet ID (from the URL of your sheet)

const SHEET_ID = import.meta.env.VITE_SHEET_ID;
// 2. Get your Google API Key (enable Google Sheets API in Google Cloud Console)

const API_KEY = import.meta.env.VITE_API_KEY; 

// 3. Ensure your 'Master Lead Log' sheet is publicly readable OR use a service account (public is easier for a simple dashboard).

// NOTE: The name 'Master Lead Log' is hardcoded here, matching your Apps Script.

const SHEET_RANGE = 'Master Lead Log!A1:K'; 

const API_URL = SHEET_ID && API_KEY 
    ? `https://sheets.googleapis.com/v4/spreadsheets/${SHEET_ID}/values/${SHEET_RANGE}?key=${API_KEY}`
    : null; // Set to null if keys are missing

// ------------------------------



// Utility to make robust API calls with exponential backoff

const fetchWithRetry = async (url, options = {}, retries = 3, delay = 1000) => {

  for (let i = 0; i < retries; i++) {

    try {

      const response = await fetch(url, options);

      if (!response.ok) {

        throw new Error(`HTTP error! Status: ${response.status}`);

      }

      return await response.json();

    } catch (error) {

      if (i < retries - 1) {

        await new Promise(resolve => setTimeout(resolve, delay * (2 ** i)));

      } else {

        throw error;

      }

    }

  }

};



// Removed ProjectHistory component



const LeadDashboard = () => {

  const [leads, setLeads] = useState([]);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState(null);

  const [selectedProjectName, setSelectedProjectName] = useState('All Projects'); // Default to All Projects



  useEffect(() => {

    const loadData = async () => {

      setLoading(true);

      setError(null);

      if (!SHEET_ID || !API_KEY) { 
        setError("ERROR: Please set VITE_SHEET_ID and VITE_API_KEY as environment variables in Vercel.");
        setLoading(false);
        return;
      }



      try {

        const data = await fetchWithRetry(API_URL);

        

        // Rows[0] is the header row, rows[1:] is the data

        const rows = data.values || [];

        if (rows.length > 1) {

          // Filter out rows that are entirely empty and skip the header

          // Added String(cell) to ensure .trim() doesn't fail on non-string cells

          const leadData = rows.slice(1).filter(row => row.some(cell => cell && String(cell).trim() !== ''));

          setLeads(leadData);

        } else {

           setLeads([]);

        }

      } catch (e) {

        console.error("Failed to fetch data:", e);

        setError(`Failed to load data from Google Sheets API. Error: ${e.message}. Check your API key, Sheet ID, and sheet permissions.`);

      } finally {

        setLoading(false);

      }

    };



    loadData();

  }, []);



  // --- LOGIC: Calculate Project Summaries (Latest Status) ---

  const projectSummaries = useMemo(() => {

    const summaryMap = new Map();

    

    leads.forEach(lead => {

      let projectName = lead[1];

      if (!projectName || String(projectName).trim() === '') return;

      

      const trimmedProjectName = String(projectName).trim(); 

      const lastUpdatedDate = new Date(lead[10]); // Last Updated is index 10



      const currentSummary = summaryMap.get(trimmedProjectName);



      // Keep only the latest entry for each project based on Last Updated date

      if (!currentSummary || lastUpdatedDate > new Date(currentSummary[10])) {

        // Update the project name in the entry to the trimmed version

        lead[1] = trimmedProjectName; 

        summaryMap.set(trimmedProjectName, lead);

      }

    });



    // Convert map values back to an array

    return Array.from(summaryMap.values());

  }, [leads]);

  // ------------------------------------------------------------------



  // Filtered logs for the specific project view (This returns ALL logs for the selected project)

  const projectLogs = useMemo(() => {

    // If 'All Projects', return an empty array.

    if (!selectedProjectName || selectedProjectName === 'All Projects') {

      return []; 

    }

    // Filter by Project Name (Index 1: Column B)

    return leads.filter(lead => String(lead[1]).trim() === selectedProjectName);

  }, [leads, selectedProjectName]);



  // Determine what data to display in the main table

  const displayedLogs = selectedProjectName === 'All Projects' 

    ? projectSummaries // Show one summary row per project

    : projectLogs;     // Show all historical logs for the selected project



  // Get a unique list of project names for the filter dropdown

  const uniqueProjects = useMemo(() => {

    // Use the trimmed names from the projectSummaries map keys for the dropdown

    const projectSet = new Set(projectSummaries.map(lead => lead[1]));

    return ['All Projects', ...Array.from(projectSet).sort()];

  }, [projectSummaries]);



  const showProjectHistory = selectedProjectName && selectedProjectName !== 'All Projects';



  if (loading) {

    return (

      <div className="flex items-center justify-center min-h-screen bg-gray-50">

        <Loader2 className="animate-spin text-indigo-500" size={32} />

        <p className="ml-3 text-lg text-indigo-500">Loading Master Lead Log...</p>

      </div>

    );

  }



  if (error) {

    return (

      <div className="min-h-screen p-8 bg-red-50">

        <h1 className="text-2xl font-bold text-red-700 mb-4">API Error</h1>

        <pre className="p-4 bg-red-100 rounded-lg text-sm whitespace-pre-wrap">{error}</pre>

        <p className="mt-4 text-red-600">Please check the instructions in the `LeadDashboard.jsx` file to ensure the API key and Sheet ID are correct, and the Google Sheets API is enabled for your project.</p>

      </div>

    );

  }

  

  // Headers for the Summary/Overview view

  const summaryHeaders = ['Project Name', 'Type', 'Stage', 'Last Updated'];

  

  // Headers for the Detailed History view

  const historyHeaders = ['Stage', 'Start Date', 'End Date', 'Task', 'Commentary', 'Updated']; 



  return (

    <div className="min-h-screen p-4 sm:p-8 bg-gray-50 font-sans">

      <header className="mb-8 flex flex-col sm:flex-row justify-between items-start sm:items-center">

        <h1 className="text-3xl font-extrabold text-gray-900 flex items-center mb-4 sm:mb-0">

          <BarChart3 className="w-8 h-8 mr-3 text-indigo-600" />

          Lead Progress Dashboard

        </h1>

        <div className="w-full sm:w-auto">

          <label htmlFor="project-filter" className="block text-sm font-medium text-gray-700">

            Select Project for History View:

          </label>

          <div className="mt-1 relative rounded-md shadow-sm">

            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">

              <Search className="h-5 w-5 text-gray-400" aria-hidden="true" />

            </div>

            <select

              id="project-filter"

              name="project-filter"

              value={selectedProjectName}

              onChange={(e) => setSelectedProjectName(e.target.value)}

              className="block w-full pl-10 pr-10 py-2 border border-gray-300 bg-white rounded-md focus:ring-indigo-500 focus:border-indigo-500 sm:text-sm appearance-none"

            >

              {uniqueProjects.map(name => (

                <option key={name} value={name}>{name}</option>

              ))}

            </select>

          </div>

        </div>

      </header>



      {/* The single table now handles both the Overview and the Detailed History */}

      <div className="mt-8 bg-white p-6 rounded-xl shadow-lg border border-gray-100">

        <h2 className="text-xl font-bold text-gray-800 mb-4">

          {/* Conditional Title */}

          {showProjectHistory ? `Detailed Log History for ${selectedProjectName}` : 'Master Lead Log Overview (Current Status)'}

        </h2>

        <div className="overflow-x-auto">

          <table className="min-w-full divide-y divide-gray-200">

            <thead className="bg-gray-50">

              <tr>

                {/* Conditional Headers */}

                {(showProjectHistory ? historyHeaders : summaryHeaders).map(header => (

                  <th key={header} className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">

                    {header}

                  </th>

                ))}

              </tr>

            </thead>

            <tbody className="bg-white divide-y divide-gray-200">

              {showProjectHistory 

                // DETAILED HISTORY VIEW (FULL LOGS, CHRONOLOGICALLY SORTED)

                ? displayedLogs

                    .sort((a, b) => new Date(a[10]) - new Date(b[10])) // Sort by Last Updated (index 10)

                    .map((log, index) => (

                      <tr key={index} className="hover:bg-indigo-50 transition duration-150">

                        <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-gray-900">{log[4]}</td> {/* Current Stage */}

                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">{log[5]}</td> {/* Stage Start Date */}

                        <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">{log[6]}</td> {/* Stage End Date */}

                        <td className="px-4 py-3 text-sm text-gray-600 max-w-xs overflow-hidden truncate" title={log[7]}>{log[7]}</td> {/* Key Tasks/Obstacles */}

                        <td className="px-4 py-3 text-sm text-gray-600 max-w-xs overflow-hidden truncate" title={log[8]}>{log[8]}</td> {/* Commentary/Instructions */}

                        <td className="px-4 py-3 whitespace-nowrap text-xs text-indigo-500">

                          <span className="flex items-center"><Clock size={12} className="mr-1"/>{new Date(log[10]).toLocaleString()}</span>

                        </td> {/* Last Updated */}

                      </tr>

                    ))

                // SUMMARY OVERVIEW VIEW (LATEST STATUS ONLY, CLICKABLE)

                : displayedLogs.map((lead, index) => ( 

                    <tr 

                      key={index} 

                      className="hover:bg-indigo-50 transition duration-150 cursor-pointer"

                      onClick={() => setSelectedProjectName(lead[1])}

                    >

                      <td className="px-4 py-3 whitespace-nowrap text-sm font-medium text-indigo-600">{lead[1]}</td>

                      <td className="px-4 py-3 whitespace-nowrap text-sm text-gray-500">{lead[2]}</td>

                      <td className="px-4 py-3 whitespace-nowrap text-sm">

                        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${

                            lead[4] === 'Negotiation' ? 'bg-yellow-100 text-yellow-800' :

                            lead[4] === 'Proposal Sent' ? 'bg-blue-100 text-blue-800' :

                            lead[4] === 'Qualified' ? 'bg-green-100 text-green-800' :

                            lead[4] === 'Closed Lost' ? 'bg-red-100 text-red-800' :

                            'bg-gray-100 text-gray-800'

                        }`}>

                          {lead[4]}

                        </span>

                      </td>

                      <td className="px-4 py-3 whitespace-nowrap text-xs text-gray-500">

                        <span className="flex items-center"><Clock size={12} className="mr-1"/>{new Date(lead[10]).toLocaleString()}</span>

                      </td>

                    </tr>

                ))}

            </tbody>

          </table>

          {leads.length === 0 && (

            <div className="py-10 text-center text-gray-500">

              <Calendar size={32} className="mx-auto mb-2 text-gray-300"/>

              No lead data found. Ensure your sheet is populated and API configuration is correct.

            </div>

          )}

        </div>

      </div>

    </div>

  );

};



export default LeadDashboard;